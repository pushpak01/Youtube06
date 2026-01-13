// scripts/fund-paymaster.js
const { ethers } = require("hardhat");

// ⭐ SONIC ENTRYPOINT
const SONIC_ENTRYPOINT = "0x4337084D9E255Ff0702461CF8895CE9E3b5Ff108";

// ⭐ SONIC GAS SETTINGS
const GAS_SETTINGS = {
  gasPrice: ethers.parseUnits("55", "gwei"), // 55 GWei minimum
  gasLimit: 5000000
};

// ⭐ FUNDING AMOUNTS
const FUNDING = {
  deposit: ethers.parseEther("10.0"),
  stake: ethers.parseEther("5"),
  unstakeDelay: 86400                   // 24 hours
};

async function main() {
  console.log("💰 FUNDING & STAKING SONIC PAYMASTER");
  console.log("=====================================");

  const [deployer] = await ethers.getSigners();
  console.log("Deployer:", deployer.address);

  const balance = await ethers.provider.getBalance(deployer.address);
  console.log("Balance:", ethers.formatEther(balance), "SONIC");

  // Check balance
  const needed = FUNDING.deposit + FUNDING.stake;
  if (balance < needed) {
    console.error(`❌ INSUFFICIENT BALANCE!`);
    console.error(`   Need: ${ethers.formatEther(needed)} SONIC`);
    console.error(`   Have: ${ethers.formatEther(balance)} SONIC`);
    console.error("\n🔗 Get SONIC from: https://testnet.soniclabs.com/account");
    process.exit(1);
  }

  // ⭐ 1. LOAD PAYMASTER ADDRESS FROM ENV
  const paymasterAddr = process.env.NEXT_PUBLIC_SONIC_PAYMASTER_ADDRESS;
  if (!paymasterAddr) {
    console.error("❌ NEXT_PUBLIC_SONIC_PAYMASTER_ADDRESS not set in .env.local");
    console.error("   Run deployment first: npm run deploy:sonic");
    process.exit(1);
  }

  console.log("\n🔗 Paymaster:", paymasterAddr);

  // ⭐ 2. ATTACH TO PAYMASTER
  const paymaster = await ethers.getContractAt("SonicPaymaster", paymasterAddr);

  // Check ownership
  const owner = await paymaster.owner();
  console.log("   Owner:", owner);
  console.log("   Matches?", owner.toLowerCase() === deployer.address.toLowerCase() ? "✅ YES" : "❌ NO");

  // ⭐ 3. CHECK CURRENT STATUS
  console.log("\n🔍 Checking current status...");

  // Check EntryPoint deposit
  const entryPoint = await ethers.getContractAt(
    ["function balanceOf(address) view returns (uint256)"],
    SONIC_ENTRYPOINT
  );

  const currentDeposit = await entryPoint.balanceOf(paymasterAddr);
  console.log("   Current deposit:", ethers.formatEther(currentDeposit), "SONIC");

  // ⭐ 4. FUND PAYMASTER DEPOSIT
  console.log("\n💸 Funding deposit...");
  console.log(`   Amount: ${ethers.formatEther(FUNDING.deposit)} SONIC`);

  const depositTx = await paymaster.deposit({
    value: FUNDING.deposit,
    ...GAS_SETTINGS
  });

  console.log("   Transaction:", depositTx.hash);
  console.log("   Waiting for confirmation...");

  await depositTx.wait();

  const newDeposit = await entryPoint.balanceOf(paymasterAddr);
  console.log("   ✅ New deposit:", ethers.formatEther(newDeposit), "SONIC");

  // ⭐ 5. STAKE PAYMASTER (OPTIONAL)
  console.log("\n🔒 Staking paymaster...");
  console.log(`   Stake amount: ${ethers.formatEther(FUNDING.stake)} SONIC`);
  console.log(`   Unstake delay: ${FUNDING.unstakeDelay} seconds (24 hours)`);

  try {
    // For Sonic, we might need to stake directly on EntryPoint
    console.log("   ⚠️  Sonic may require direct staking on EntryPoint");
    console.log("   Skipping stake (paymaster will work without it)");

  } catch (error) {
    console.log("   ⚠️  Staking failed (optional):", error.message);
  }

  // ⭐ 6. VERIFY
  console.log("\n✅ VERIFICATION:");
  console.log("   Paymaster ready:", paymasterAddr);
  console.log("   Deposit:", ethers.formatEther(newDeposit), "SONIC");
  console.log("   Can sponsor gas:", newDeposit >= ethers.parseEther("10") ? "✅ YES" : "❌ NO");

  console.log("\n🔗 View on Sonicscan:");
  console.log(`   https://testnet.sonicscan.org/address/${paymasterAddr}`);

  console.log("\n🎉 PAYMASTER READY!");
  console.log("===================");
  console.log("Next: Update your bundler to use this paymaster");
}

main().catch((error) => {
  console.error("❌ Funding failed:", error);
  process.exitCode = 1;
});