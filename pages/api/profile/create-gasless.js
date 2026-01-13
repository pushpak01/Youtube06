// pages/api/profile/create-gasless.js
import { ethers } from "ethers";
import { sonicERC4337 } from "../../../utils/sonic/erc4337";

// Server-side environment variables
const BUNDLER_RPC = process.env.SONIC_BUNDLER_URL;
const DEPLOYER_PRIVATE_KEY = process.env.DEPLOYER_PRIVATE_KEY;

// Validate server-side environment variables
if (!DEPLOYER_PRIVATE_KEY) {
  console.error("❌ DEPLOYER_PRIVATE_KEY is not set in server environment variables");
}

export default async function handler(req, res) {
  console.log("\n🚀 Gasless Profile Creation API");
  console.log("========================================");

  if (req.method !== "POST") {
    return res.status(405).json({
      success: false,
      error: "Method not allowed. Use POST."
    });
  }

  try {
    const { username, password, storjUrl, nickname, bio, profilePictureId } = req.body;

    // Validate input
    if (!username || !password || !nickname) {
      return res.status(400).json({
        success: false,
        error: "Missing required fields: username, password, nickname"
      });
    }

    console.log("📝 Request data:");
    console.log("   Username:", username);
    console.log("   Nickname:", nickname);
    console.log("   Bio length:", bio?.length || 0);

    /* ========== STEP 1: DERIVE OWNER WALLET ========== */
    console.log("\n1. 🧑 Deriving owner wallet...");

    // In production, use a proper key derivation function
    // For demo, using simple hash
    const ownerPrivateKey = ethers.keccak256(
      ethers.toUtf8Bytes(username + password + "sonic-salt")
    );
    const ownerWallet = new ethers.Wallet(ownerPrivateKey);
    const ownerAddress = sonicERC4337.normalizeAddress(ownerWallet.address);

    console.log("   Owner address:", ownerAddress);

    /* ========== STEP 2: GET ACCOUNT INFO ========== */
    console.log("\n2. 🔍 Getting smart account info...");

    const accountInfo = await sonicERC4337.getAccountInfo(ownerAddress, username);
    console.log("   Smart account:", accountInfo.address);
    console.log("   Needs deployment:", accountInfo.initCode !== "0x");

    /* ========== STEP 3: GET NONCE ========== */
    console.log("\n3. 🔢 Getting nonce...");

    const nonce = await sonicERC4337.getNonce(accountInfo.address);
    console.log("   Nonce:", nonce.toString());

    /* ========== STEP 4: CHECK PAYMASTER ========== */
    console.log("\n4. 💰 Checking paymaster...");

    await sonicERC4337.checkPaymasterDeposit();

    /* ========== STEP 5: BUILD CALL DATA ========== */
    console.log("\n5. 📝 Building call data...");

    // Encode profile creation
    const profileCallData = sonicERC4337.encodeProfileCreation(
      nickname,
      bio || "",
      storjUrl || "",
      profilePictureId || 1
    );

    // Encode execute call to the wallet
    const callData = sonicERC4337.encodeExecuteCall(
      accountInfo.address, // destination (self)
      0n, // value
      profileCallData // data
    );

    console.log("   Call data built (length:", callData.length, "bytes)");

    /* ========== STEP 6: BUILD USEROPERATION ========== */
    console.log("\n6. 🏗️ Building UserOperation...");

    const userOp = await sonicERC4337.buildUserOp({
      sender: accountInfo.address,
      initCode: accountInfo.initCode,
      callData: callData,
      nonce: nonce
    });

    /* ========== STEP 7: GET USEROP HASH ========== */
    console.log("\n7. 🔢 Getting UserOp hash...");

    const userOpHash = await sonicERC4337.getUserOpHash(userOp);

    /* ========== STEP 8: ADD USER SIGNATURE ========== */
    console.log("\n8. ✍️ Adding user signature...");

    const userSignature = await sonicERC4337.signUserOpHash(userOpHash, ownerAddress);
    userOp.signature = userSignature;

    /* ========== STEP 9: ADD PAYMASTER SIGNATURE ========== */
    console.log("\n9. 🔑 Adding paymaster signature...");

    if (!DEPLOYER_PRIVATE_KEY) {
      throw new Error("Paymaster signing key not configured. Set DEPLOYER_PRIVATE_KEY in .env");
    }

    const userOpWithPaymaster = await sonicERC4337.addPaymasterSignature(
      userOp,
      userOpHash,
      DEPLOYER_PRIVATE_KEY
    );

    /* ========== STEP 10: SEND TO BUNDLER ========== */
    console.log("\n10. 📤 Sending to bundler...");

    if (!BUNDLER_RPC) {
      throw new Error("Bundler URL not configured. Set SONIC_BUNDLER_URL in .env");
    }

    console.log("   Bundler URL:", BUNDLER_RPC);

    // Create bundler provider
    const bundlerProvider = new ethers.JsonRpcProvider(BUNDLER_RPC);

    // Test bundler connection
    try {
      const chainId = await bundlerProvider.send("eth_chainId", []);
      const supportedEntryPoints = await bundlerProvider.send("eth_supportedEntryPoints", []);

      console.log("   ✅ Bundler connected");
      console.log("   Chain ID:", parseInt(chainId));
      console.log("   Supported entry points:", supportedEntryPoints.length);

    } catch (error) {
      console.error("   ❌ Bundler connection failed:", error.message);
      throw new Error(`Bundler at ${BUNDLER_RPC} is not responding. Make sure it's running.`);
    }

    // Send UserOperation
    const userOpHashResponse = await bundlerProvider.send("eth_sendUserOperation", [
      userOpWithPaymaster,
      sonicERC4337.getEntryPointAddress()
    ]);

    console.log("\n✅ UserOperation submitted!");
    console.log("   UserOp Hash:", userOpHashResponse);

    /* ========== STEP 11: WAIT FOR RECEIPT ========== */
    console.log("\n11. ⏳ Waiting for receipt...");

    let receipt = null;
    let attempts = 0;
    const maxAttempts = 30;

    while (attempts < maxAttempts && !receipt) {
      attempts++;
      await new Promise(resolve => setTimeout(resolve, 1000));

      try {
        const opReceipt = await bundlerProvider.send("eth_getUserOperationReceipt", [userOpHashResponse]);
        if (opReceipt) {
          receipt = opReceipt;
          console.log(`   ✅ Receipt received after ${attempts} seconds`);
          break;
        }
      } catch (error) {
        // Continue polling
      }

      if (attempts % 5 === 0) {
        console.log(`   ...${attempts}/${maxAttempts} seconds`);
      }
    }

    /* ========== STEP 12: RETURN RESPONSE ========== */
    const response = {
      success: true,
      userOpHash: userOpHashResponse,
      smartAccount: accountInfo.address,
      owner: ownerAddress,
      needsDeployment: accountInfo.initCode !== "0x",
      timestamp: new Date().toISOString()
    };

    if (receipt) {
      response.transactionHash = receipt.receipt?.transactionHash;
      response.blockNumber = receipt.receipt?.blockNumber;
      response.success = receipt.success || false;
      response.message = receipt.success
        ? "Profile created successfully with gas sponsorship"
        : "Profile creation transaction failed";

      if (receipt.receipt?.transactionHash) {
        response.explorerUrl = `https://testnet.sonicscan.org/tx/${receipt.receipt.transactionHash}`;
      }
    } else {
      response.message = "UserOperation submitted. Transaction is pending confirmation.";
      response.note = "Check back in 15-30 seconds for confirmation";
    }

    console.log("\n🎉 API Request Complete!");
    console.log("   Smart Account:", response.smartAccount);
    console.log("   UserOp Hash:", response.userOpHash);
    if (response.transactionHash) {
      console.log("   Transaction:", response.transactionHash);
    }

    return res.status(200).json(response);

  } catch (error) {
    console.error("\n❌ API Error:", error);
    console.error("Stack:", error.stack);

    return res.status(500).json({
      success: false,
      error: error.message,
      details: process.env.NODE_ENV === 'development' ? error.stack : undefined,
      timestamp: new Date().toISOString()
    });
  }
}