// scripts/test-gasless-frontend.js
const axios = require('axios');

async function testGaslessProfile() {
  console.log("🧪 Testing Gasless Profile Creation\n");

  const API_URL = "http://localhost:3000/api/profile/create-gasless";

  const testData = {
    username: "testuser" + Date.now(),
    password: "testpassword123",
    storjUrl: "https://storj.io/user/test",
    nickname: "Sonic Tester",
    bio: "Testing gasless profiles on Sonic",
    profilePictureId: 3
  };

  console.log("📤 Sending request to:", API_URL);
  console.log("📝 Data:", testData);

  try {
    const response = await axios.post(API_URL, testData, {
      headers: { 'Content-Type': 'application/json' },
      timeout: 30000
    });

    console.log("\n✅ Response:", JSON.stringify(response.data, null, 2));

    if (response.data.success) {
      console.log("\n🎉 Success! Gasless profile created!");
      console.log(`Smart Account: ${response.data.smartAccount}`);
      console.log(`UserOp Hash: ${response.data.userOpHash}`);

      if (response.data.transactionHash) {
        console.log(`Transaction: https://testnet.sonicscan.org/tx/${response.data.transactionHash}`);
      }
    }

  } catch (error) {
    console.error("\n❌ Error:", error.response?.data || error.message);
  }
}

testGaslessProfile();