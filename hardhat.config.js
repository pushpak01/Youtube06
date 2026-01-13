require("@nomicfoundation/hardhat-ethers");
require("dotenv").config({ path: '.env.local' });

console.log("🔧 Hardhat Config - Sonic v0.8");

/** @type import('hardhat/config').HardhatUserConfig */
module.exports = {
  solidity: {
    version: "0.8.28", // ⭐ MUST be 0.8.28 for EntryPoint v0.8
    settings: {
      evmVersion: "cancun", // ⭐ CRITICAL: Sonic uses Cancun
      viaIR: true,
      optimizer: {
        enabled: true,
        runs: 200
      }
    }
  },

  networks: {
    // ⭐ SONIC TESTNET ONLY
    sonicTestnet: {
      url: process.env.SONIC_RPC_URL || "https://rpc.testnet.soniclabs.com",
      accounts: process.env.DEPLOYER_PRIVATE_KEY ? [process.env.DEPLOYER_PRIVATE_KEY] : [],
      chainId: 14601,

      // ⭐ SONIC GAS SETTINGS (CRITICAL)
      gas: 5000000, // Higher limit for ERC-4337
      gasPrice: 55000000000, // 55 GWei - SONIC MINIMUM
      maxFeePerGas: 55000000001, // 55 GWei + 1 wei for EIP-1559
      maxPriorityFeePerGas: 1, // 1 wei - SONIC default

      timeout: 120000, // 2 minutes

      // ⭐ SONIC OFFICIAL ENTRYPOINT v0.8
      entryPoint: "0x4337084D9E255Ff0702461CF8895CE9E3b5Ff108"
    }
  },

  paths: {
    sources: "./contracts",
    cache: "./cache",
    artifacts: "./artifacts"
  },

  mocha: {
    timeout: 60000
  }
};