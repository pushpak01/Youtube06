// utils/sonic/erc4337.js
import { ethers } from "ethers";

/* ================================================================
   ENVIRONMENT CONFIGURATION - USING ENV VARIABLES
================================================================ */
// Client-side accessible variables (from .env.local)
const ENTRY_POINT = process.env.NEXT_PUBLIC_SONIC_ENTRY_POINT_ADDRESS;
const FACTORY = process.env.NEXT_PUBLIC_SONIC_ACCOUNT_FACTORY_ADDRESS;
const PAYMASTER = process.env.NEXT_PUBLIC_SONIC_PAYMASTER_ADDRESS;
const RPC_URL = process.env.SONIC_RPC_URL;
const CHAIN_ID = parseInt(process.env.NEXT_PUBLIC_SONIC_CHAIN_ID || "14601");

// Validate required environment variables
const requiredEnvVars = {
  ENTRY_POINT,
  FACTORY,
  PAYMASTER,
  RPC_URL
};

console.log("🚀 Sonic ERC4337 Config:");
console.log("   EntryPoint:", ENTRY_POINT);
console.log("   Factory:", FACTORY);
console.log("   Paymaster:", PAYMASTER);
console.log("   RPC:", RPC_URL);
console.log("   Chain ID:", CHAIN_ID);

/* ================================================================
   PROVIDER & CONSTANTS
================================================================ */
export const sonicProvider = new ethers.JsonRpcProvider(RPC_URL);

// Your deployed factory ABI (ProfileAccountFactory.sol)
const FACTORY_ABI = [
  "function createAccount(address owner, uint256 salt) returns (address)",
  "function createAccountWithUsername(address owner, string memory username) returns (address)",
  "function getAddress(address owner, uint256 salt) view returns (address)",
  "function getAddressByUsername(address owner, string memory username) view returns (address)",
  "function accountExists(address owner, uint256 salt) view returns (bool)",
  "function accountExistsByUsername(address owner, string memory username) view returns (bool)",
  "function entryPoint() view returns (address)"
];

// EntryPoint v0.8 ABI
const ENTRY_POINT_ABI = [
  "function getNonce(address sender, uint192 key) view returns (uint256)",
  "function getUserOpHash(tuple(address sender, uint256 nonce, bytes initCode, bytes callData, bytes32 accountGasLimits, uint256 preVerificationGas, bytes32 gasFees, bytes paymasterAndData, bytes signature) userOp) external view returns (bytes32)",
  "function balanceOf(address account) view returns (uint256)"
];

// Your wallet ABI (UserProfile4337.sol)
const WALLET_ABI = [
  "function execute(address dest, uint256 value, bytes calldata func) external",
  "function setProfile(string memory nickname, string memory bio, string memory storjUrl, uint256 pictureId) external",
  "function owner() view returns (address)",
  "function entryPoint() view returns (address)"
];

/* ================================================================
   UTILITY FUNCTIONS
================================================================ */
export function normalizeAddress(addr) {
  if (!addr || !ethers.isAddress(addr)) return addr;
  return ethers.getAddress(addr).toLowerCase();
}

export function validateAddress(addr, name = "Address") {
  if (!ethers.isAddress(addr)) {
    throw new Error(`${name} is not a valid address: ${addr}`);
  }
  return normalizeAddress(addr);
}

const NORMALIZED_ENTRY_POINT = validateAddress(ENTRY_POINT, "ENTRY_POINT");
const NORMALIZED_FACTORY = validateAddress(FACTORY, "FACTORY");
const NORMALIZED_PAYMASTER = validateAddress(PAYMASTER, "PAYMASTER");

/* ================================================================
   CORE FUNCTIONS
================================================================ */

/**
 * Get salt from username (matches your factory logic)
 */
export function getSaltFromUsername(owner, username) {
  const normalizedOwner = normalizeAddress(owner);
  const hash = ethers.keccak256(
    ethers.solidityPacked(["string", "address", "string"], ["PROFILE", normalizedOwner, username])
  );
  return BigInt(hash);
}

/**
 * Get smart account address by username
 */
export async function getSmartAccountAddressByUsername(owner, username) {
  try {
    const factory = new ethers.Contract(NORMALIZED_FACTORY, FACTORY_ABI, sonicProvider);
    const address = await factory.getAddressByUsername(owner, username);
    console.log("✅ Got address from factory:", address);
    return validateAddress(address, "Smart Account");
  } catch (error) {
    console.error("❌ Error getting address:", error.message);
    throw new Error(`Failed to get address for ${username}: ${error.message}`);
  }
}

/**
 * Check if account exists and needs deployment
 */
export async function getAccountInfo(owner, username) {
  console.log(`\n🔍 Getting account info for ${username}...`);

  const normalizedOwner = normalizeAddress(owner);

  try {
    const factory = new ethers.Contract(NORMALIZED_FACTORY, FACTORY_ABI, sonicProvider);

    // Get address
    const address = await factory.getAddressByUsername(normalizedOwner, username);
    const normalizedAddress = validateAddress(address, "Smart Account");

    // Check if account exists
    const exists = await factory.accountExistsByUsername(normalizedOwner, username);
    console.log("   Address:", normalizedAddress);
    console.log("   Exists:", exists);

    // Get salt
    const salt = getSaltFromUsername(normalizedOwner, username);

    // Build initCode if needed
    let initCode = "0x";
    if (!exists) {
      console.log("   Building initCode for deployment...");
      const createCalldata = factory.interface.encodeFunctionData(
        "createAccountWithUsername",
        [normalizedOwner, username]
      );
      initCode = ethers.solidityPacked(
        ["address", "bytes"],
        [NORMALIZED_FACTORY, createCalldata]
      );
    }

    return {
      address: normalizedAddress,
      initCode,
      salt,
      exists,
      factory: NORMALIZED_FACTORY
    };

  } catch (error) {
    console.error("❌ Error getting account info:", error.message);
    throw error;
  }
}

/**
 * Get nonce from EntryPoint
 */
export async function getNonce(senderAddress, key = 0) {
  try {
    const entryPoint = new ethers.Contract(NORMALIZED_ENTRY_POINT, ENTRY_POINT_ABI, sonicProvider);
    const nonce = await entryPoint.getNonce(senderAddress, key);
    console.log("✅ Nonce for", senderAddress, ":", nonce.toString());
    return nonce;
  } catch (error) {
    console.error("❌ Error getting nonce:", error.message);
    // Return 0 if account doesn't exist yet
    return 0n;
  }
}

/**
 * Build packed UserOperation for Sonic v0.8
 */
export async function buildUserOp({
  sender,
  initCode,
  callData,
  nonce
}) {
  console.log("\n🔧 Building UserOperation...");

  const normalizedSender = validateAddress(sender, "Sender");

  // Gas settings for Sonic Testnet
  const SONIC_MIN_BASE_FEE_GWEI = 55;
  const maxPriorityFeePerGas = 1n; // 1 wei
  const baseFeeToUse = ethers.parseUnits(SONIC_MIN_BASE_FEE_GWEI.toString(), "gwei");
  const maxFeePerGas = baseFeeToUse + maxPriorityFeePerGas;

  // Gas limits
  const hasInitCode = initCode && initCode !== "0x";
  const gasLimits = {
    callGasLimit: hasInitCode ? 2500000n : 800000n,
    verificationGasLimit: hasInitCode ? 2000000n : 1000000n,
    preVerificationGas: hasInitCode ? 200000n : 100000n
  };

  console.log("   Sender:", normalizedSender);
  console.log("   Has initCode:", hasInitCode);
  console.log("   Nonce:", nonce.toString());
  console.log("   Gas - maxFeePerGas:", ethers.formatUnits(maxFeePerGas, "gwei"), "gwei");

  // Paymaster placeholder data
  const validUntil = Math.floor(Date.now() / 1000) + 3600; // 1 hour
  const validAfter = Math.floor(Date.now() / 1000);
  const validUntilHex = ethers.toBeHex(validUntil).slice(2).padStart(12, '0');
  const validAfterHex = ethers.toBeHex(validAfter).slice(2).padStart(12, '0');
  const placeholderSig = '00'.repeat(65);
  const paymasterAndData = NORMALIZED_PAYMASTER.slice(2) + validUntilHex + validAfterHex + placeholderSig;

  // Build PACKED UserOperation (v0.8 format)
  const userOp = {
    sender: normalizedSender,
    nonce: ethers.toBeHex(nonce),
    initCode: initCode || "0x",
    callData: callData || "0x",
    // PACKED fields for v0.8:
    accountGasLimits: ethers.solidityPacked(
      ["uint128", "uint128"],
      [gasLimits.verificationGasLimit, gasLimits.callGasLimit]
    ),
    preVerificationGas: ethers.toBeHex(gasLimits.preVerificationGas),
    gasFees: ethers.solidityPacked(
      ["uint128", "uint128"],
      [maxPriorityFeePerGas, maxFeePerGas]
    ),
    paymasterAndData: "0x" + paymasterAndData,
    signature: "0x"
  };

  console.log("✅ UserOperation built");
  return userOp;
}

/**
 * Get UserOp hash from EntryPoint
 */
export async function getUserOpHash(userOp) {
  console.log("\n🔢 Getting UserOp Hash...");

  const entryPoint = new ethers.Contract(NORMALIZED_ENTRY_POINT, ENTRY_POINT_ABI, sonicProvider);

  // Create a copy without signature for hashing
  const userOpForHash = {
    ...userOp,
    signature: "0x"
  };

  try {
    const hash = await entryPoint.getUserOpHash([
      userOpForHash.sender,
      userOpForHash.nonce,
      userOpForHash.initCode,
      userOpForHash.callData,
      userOpForHash.accountGasLimits,
      userOpForHash.preVerificationGas,
      userOpForHash.gasFees,
      userOpForHash.paymasterAndData,
      userOpForHash.signature
    ]);

    console.log("✅ UserOp Hash:", hash.substring(0, 20) + "...");
    return hash;
  } catch (error) {
    console.error("❌ Error getting UserOp hash:", error.message);
    throw error;
  }
}

/**
 * Sign UserOp hash (Your UserProfile4337 expects: first 20 bytes = owner address)
 */
export async function signUserOpHash(userOpHash, ownerAddress) {
  console.log("\n✍️  Creating signature...");

  // Your wallet uses simple signature: first 20 bytes = owner address
  const signature = ethers.zeroPad(ownerAddress, 20);

  console.log("✅ Signature (owner address padded to 20 bytes):", signature);
  return signature;
}

/**
 * Add paymaster signature to UserOp
 */
export async function addPaymasterSignature(userOp, userOpHash, paymasterPrivateKey) {
  console.log("\n🔑 Adding paymaster signature...");

  if (!paymasterPrivateKey) {
    throw new Error("Paymaster private key is required");
  }

  try {
    const paymasterWallet = new ethers.Wallet(paymasterPrivateKey);
    const paymasterSignature = await paymasterWallet.signingKey.sign(userOpHash);

    // Build paymasterAndData with signature
    const validUntil = Math.floor(Date.now() / 1000) + 3600;
    const validAfter = Math.floor(Date.now() / 1000);
    const validUntilHex = ethers.toBeHex(validUntil).slice(2).padStart(12, '0');
    const validAfterHex = ethers.toBeHex(validAfter).slice(2).padStart(12, '0');
    const sigHex = paymasterSignature.serialized.slice(2);

    const paymasterAndData = NORMALIZED_PAYMASTER.slice(2) + validUntilHex + validAfterHex + sigHex;

    const updatedUserOp = {
      ...userOp,
      paymasterAndData: "0x" + paymasterAndData
    };

    console.log("✅ Paymaster signature added");
    return updatedUserOp;

  } catch (error) {
    console.error("❌ Error adding paymaster signature:", error.message);
    throw error;
  }
}

/**
 * Check paymaster deposit
 */
export async function checkPaymasterDeposit() {
  console.log("\n💰 Checking paymaster deposit...");

  try {
    const entryPoint = new ethers.Contract(NORMALIZED_ENTRY_POINT, ENTRY_POINT_ABI, sonicProvider);
    const deposit = await entryPoint.balanceOf(NORMALIZED_PAYMASTER);

    const depositEth = ethers.formatEther(deposit);
    console.log("   Paymaster deposit:", depositEth, "SONIC");

    if (deposit === 0n) {
      console.warn("⚠️  WARNING: Paymaster has ZERO deposit!");
    }

    return deposit;
  } catch (error) {
    console.error("   ❌ Error checking deposit:", error.message);
    return 0n;
  }
}

/**
 * Test factory connection
 */
export async function testFactoryConnection(owner, username) {
  console.log("\n🧪 Testing Factory Connection...");

  try {
    const factory = new ethers.Contract(NORMALIZED_FACTORY, FACTORY_ABI, sonicProvider);

    // Check factory code exists
    const factoryCode = await sonicProvider.getCode(NORMALIZED_FACTORY);
    if (factoryCode === "0x") {
      return {
        success: false,
        error: `Factory contract not deployed at ${NORMALIZED_FACTORY}`
      };
    }

    // Get entryPoint from factory
    const factoryEntryPoint = await factory.entryPoint();
    console.log("✅ Factory EntryPoint:", factoryEntryPoint);

    // Get predicted address
    const predictedAddress = await factory.getAddressByUsername(owner, username);
    console.log("✅ Predicted address:", predictedAddress);

    // Check if account exists
    const exists = await factory.accountExistsByUsername(owner, username);
    console.log("✅ Account exists:", exists);

    return {
      success: true,
      factory: NORMALIZED_FACTORY,
      entryPoint: factoryEntryPoint,
      predictedAddress: predictedAddress,
      accountExists: exists
    };

  } catch (error) {
    console.error("❌ Factory test failed:", error.message);
    return {
      success: false,
      error: error.message
    };
  }
}

/**
 * Create wallet interface for encoding calls
 */
export function getWalletInterface() {
  return new ethers.Interface(WALLET_ABI);
}

/**
 * Create profile call data
 */
export function encodeProfileCreation(nickname, bio = "", storjUrl = "", pictureId = 1) {
  const walletInterface = getWalletInterface();
  return walletInterface.encodeFunctionData("setProfile", [
    nickname,
    bio,
    storjUrl,
    pictureId
  ]);
}

/**
 * Encode execute call for wallet
 */
export function encodeExecuteCall(destination, value, data) {
  const walletInterface = getWalletInterface();
  return walletInterface.encodeFunctionData("execute", [
    destination,
    value,
    data
  ]);
}

/* ================================================================
   EXPORT
================================================================ */
export const sonicERC4337 = {
  // Address helpers
  normalizeAddress,
  validateAddress,
  getSaltFromUsername,

  // Account functions
  getSmartAccountAddressByUsername,
  getAccountInfo,
  getNonce,

  // UserOperation functions
  buildUserOp,
  getUserOpHash,

  // Signature functions
  signUserOpHash,
  addPaymasterSignature,

  // Utility functions
  checkPaymasterDeposit,
  testFactoryConnection,
  getWalletInterface,
  encodeProfileCreation,
  encodeExecuteCall,

  // Providers and constants
  getProvider: () => sonicProvider,
  getFactoryAddress: () => NORMALIZED_FACTORY,
  getEntryPointAddress: () => NORMALIZED_ENTRY_POINT,
  getPaymasterAddress: () => NORMALIZED_PAYMASTER,
  getChainId: () => CHAIN_ID,

  // Raw addresses for debugging
  _raw: {
    entryPoint: ENTRY_POINT,
    factory: FACTORY,
    paymaster: PAYMASTER,
    rpcUrl: RPC_URL
  }
};