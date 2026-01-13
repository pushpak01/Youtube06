const { ethers } = require("hardhat");

const SONIC_ENTRYPOINT = "0x4337084D9E255Ff0702461CF8895CE9E3b5Ff108";

async function main() {
  console.log("🚀 Deploying for Sonic EntryPoint v0.8...");

  const [deployer] = await ethers.getSigners();
  console.log("Deployer:", deployer.address);
  console.log("Balance:", ethers.formatEther(await ethers.provider.getBalance(deployer.address)), "SONIC");

  // 1. Deploy Account
  console.log("\n📦 Deploying SonicAccount...");
  const SonicAccount = await ethers.getContractFactory("SonicAccount");
  const account = await SonicAccount.deploy(SONIC_ENTRYPOINT);
  await account.waitForDeployment();
  const accountAddr = await account.getAddress();
  console.log("✅ Account:", accountAddr);

  // 2. Deploy Factory
  console.log("\n🏭 Deploying SonicAccountFactory...");
  const SonicAccountFactory = await ethers.getContractFactory("SonicAccountFactory");
  const factory = await SonicAccountFactory.deploy(accountAddr, SONIC_ENTRYPOINT);
  await factory.waitForDeployment();
  const factoryAddr = await factory.getAddress();
  console.log("✅ Factory:", factoryAddr);

  // 3. Deploy Paymaster
  console.log("\n💰 Deploying SonicPaymaster...");
  const SonicPaymaster = await ethers.getContractFactory("SonicPaymaster");
  const paymaster = await SonicPaymaster.deploy(SONIC_ENTRYPOINT, factoryAddr);
  await paymaster.waitForDeployment();
  const paymasterAddr = await paymaster.getAddress();
  console.log("✅ Paymaster:", paymasterAddr);

  console.log("\n🎉 DEPLOYMENT COMPLETE!");
  console.log("=========================");
  console.log("\n📝 Update your .env.local:");
  console.log(`NEXT_PUBLIC_SONIC_ACCOUNT_FACTORY_ADDRESS=${factoryAddr}`);
  console.log(`NEXT_PUBLIC_SONIC_PAYMASTER_ADDRESS=${paymasterAddr}`);
  console.log(`NEXT_PUBLIC_SONIC_ENTRY_POINT_ADDRESS=${SONIC_ENTRYPOINT}`);
  console.log("\n💰 Next: Run 'npm run fund:paymaster'");
}

main().catch(console.error);