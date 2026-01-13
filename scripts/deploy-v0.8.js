// deploy-v0.8.js
const hre = require("hardhat");
const { ethers } = require("hardhat");

async function main() {
  console.log("🚀 Deploying v0.8 4337 Stack for Sonic...");

  // v0.8 EntryPoint on Sonic
  const ENTRY_POINT_V8 = "0x4337084D9E255Ff0702461CF8895CE9E3b5Ff108";
  const [deployer] = await ethers.getSigners();

  // 1. Deploy Factory
  console.log("\n📦 Step 1: Deploying ProfileAccountFactory...");
  const ProfileAccountFactory = await ethers.getContractFactory("ProfileAccountFactory");
  const factory = await ProfileAccountFactory.deploy(ENTRY_POINT_V8);
  await factory.deployed();
  console.log("✅ Factory deployed to:", factory.address);
  console.log("📝 TX hash:", factory.deployTransaction.hash);

  // 2. Deploy Paymaster
  console.log("\n💰 Step 2: Deploying VPaymaster...");
  const VPaymaster = await ethers.getContractFactory("VPaymaster");
  const paymaster = await VPaymaster.deploy(ENTRY_POINT_V8, deployer.address);
  await paymaster.deployed();
  console.log("✅ Paymaster deployed to:", paymaster.address);
  console.log("📝 TX hash:", paymaster.deployTransaction.hash);

  // 3. Setup Paymaster
  console.log("\n🔧 Step 3: Configuring Paymaster...");
  const tx1 = await paymaster.trustFactory(factory.address);
  await tx1.wait();
  console.log("✅ Factory trusted in Paymaster");

  // Optional: Add stake (required for paymaster to work)
  console.log("\n🎯 Step 4: Adding stake to Paymaster (optional)...");
  const stakeAmount = ethers.utils.parseEther("0.1"); // 0.1 ETH
  const tx2 = await paymaster.addStake(86400, { value: stakeAmount }); // 1 day unstake delay
  await tx2.wait();
  console.log("✅ Stake added:", ethers.utils.formatEther(stakeAmount), "ETH");

  // Optional: Deposit gas funds
  const depositAmount = ethers.utils.parseEther("1"); // 1 ETH
  const tx3 = await paymaster.deposit({ value: depositAmount });
  await tx3.wait();
  console.log("✅ Gas deposited:", ethers.utils.formatEther(depositAmount), "ETH");

  console.log("\n🌐 Explorer Links (Sonic Testnet):");
  console.log("Factory: https://testnet.sonicscan.org/address/" + factory.address);
  console.log("Paymaster: https://testnet.sonicscan.org/address/" + paymaster.address);
  console.log("EntryPoint: https://testnet.sonicscan.org/address/" + ENTRY_POINT_V8);

  console.log("\n✅ Deployment Complete!");
  console.log("\n📋 Configuration:");
  console.log("EntryPoint:", ENTRY_POINT_V8);
  console.log("Factory:", factory.address);
  console.log("Paymaster:", paymaster.address);
  console.log("Owner:", deployer.address);

  return {
    entryPoint: ENTRY_POINT_V8,
    factoryAddress: factory.address,
    paymasterAddress: paymaster.address,
  };
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error("❌ Error:", error);
    process.exit(1);
  });