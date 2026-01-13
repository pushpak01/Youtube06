// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import "@openzeppelin/contracts/utils/Create2.sol";
import "./UserProfile4337.sol";

/**
 * @title ProfileAccountFactory - Creates UserProfile4337 wallets for v0.8
 * @dev Uses CREATE2 with v0.8 EntryPoint compatibility
 */
contract ProfileAccountFactory {
    address public immutable entryPoint;

    event AccountCreated(address indexed account, address indexed owner, uint256 salt);
    event AccountPredicted(address indexed account, address indexed owner, uint256 salt);

    constructor(address _entryPoint) {
        entryPoint = _entryPoint;
    }

    /**
     * @dev Create a new UserProfile4337 wallet
     * @param owner The EOA that will control this wallet
     * @param salt Additional randomness for address
     */
    function createAccount(address owner, uint256 salt) public returns (address) {
        address addr = getAddress(owner, salt);

        if (addr.code.length > 0) {
            return addr; // Already exists
        }

        bytes memory deployment = abi.encodePacked(
            type(UserProfile4337).creationCode,
            abi.encode(entryPoint, owner)
        );

        addr = Create2.deploy(0, bytes32(salt), deployment);
        emit AccountCreated(addr, owner, salt);
        return addr;
    }

    /**
     * @dev Create account with username-based salt
     */
    function createAccountWithUsername(address owner, string memory username)
        external
        returns (address)
    {
        uint256 salt = uint256(keccak256(abi.encodePacked("PROFILE", owner, username)));
        return createAccount(owner, salt);
    }

    /**
     * @dev Predict address before creation
     */
    function getAddress(address owner, uint256 salt) public view returns (address) {
        bytes memory deployment = abi.encodePacked(
            type(UserProfile4337).creationCode,
            abi.encode(entryPoint, owner)
        );

        bytes32 hash = keccak256(
            abi.encodePacked(
                bytes1(0xff),
                address(this),
                bytes32(salt),
                keccak256(deployment)
            )
        );

        address predicted = address(uint160(uint256(hash)));
        emit AccountPredicted(predicted, owner, salt);
        return predicted;
    }

    /**
     * @dev Get address using username hash as salt
     */
    function getAddressByUsername(address owner, string memory username)
        public
        view
        returns (address)
    {
        uint256 salt = uint256(keccak256(abi.encodePacked("PROFILE", owner, username)));
        return getAddress(owner, salt);
    }

    /**
     * @dev Check if account exists
     */
    function accountExists(address owner, uint256 salt) external view returns (bool) {
        address addr = getAddress(owner, salt);
        return addr.code.length > 0;
    }

    /**
     * @dev Check if account exists by username
     */
    function accountExistsByUsername(address owner, string memory username)
        external
        view
        returns (bool)
    {
        address addr = getAddressByUsername(owner, username);
        return addr.code.length > 0;
    }
}