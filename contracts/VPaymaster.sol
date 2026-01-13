// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import "@account-abstraction/contracts/interfaces/IEntryPoint.sol";
import "@account-abstraction/contracts/interfaces/IPaymaster.sol";
import "@openzeppelin/contracts/access/Ownable.sol";

/**
 * @title VPaymaster - Full IPaymaster implementation
 */
contract VPaymaster is IPaymaster, Ownable {
    IEntryPoint public immutable entryPoint;

    mapping(address => bool) public trustedFactories;
    mapping(address => bool) public trustedAccounts;

    event PaymasterSponsored(address indexed user, uint256 maxCost);
    event FactoryTrusted(address indexed factory);
    event AccountTrusted(address indexed account);

    constructor(IEntryPoint _entryPoint, address initialOwner) Ownable(initialOwner) {
        entryPoint = _entryPoint;
    }

    function validatePaymasterUserOp(
        UserOperation calldata userOp,
        bytes32 userOpHash,
        uint256 maxCost
    ) external override returns (bytes memory context, uint256 validationData) {
        require(msg.sender == address(entryPoint), "Only EntryPoint");

        // Check if trusted
        require(
            trustedAccounts[userOp.sender] || _isFromTrustedFactory(userOp),
            "Not trusted"
        );

        // Accept the operation
        validationData = 0;
        context = new bytes(0);

        emit PaymasterSponsored(userOp.sender, maxCost);
    }

    function _isFromTrustedFactory(UserOperation calldata userOp) internal view returns (bool) {
        if (userOp.initCode.length == 0) return false;

        // Extract factory from initCode (first 20 bytes)
        address factory;
        assembly {
            factory := shr(96, calldataload(add(userOp.initCode.offset, 32)))
        }

        return trustedFactories[factory];
    }

    function postOp(
        PostOpMode mode,
        bytes calldata context,
        uint256 actualGasCost
    ) external override {
        // Required by interface - can be empty for sponsored transactions
        require(msg.sender == address(entryPoint), "Only EntryPoint");
    }

    // Admin functions
    function trustFactory(address factory) external onlyOwner {
        trustedFactories[factory] = true;
        emit FactoryTrusted(factory);
    }

    function untrustFactory(address factory) external onlyOwner {
        trustedFactories[factory] = false;
    }

    function trustAccount(address account) external onlyOwner {
        trustedAccounts[account] = true;
        emit AccountTrusted(account);
    }

    function untrustAccount(address account) external onlyOwner {
        trustedAccounts[account] = false;
    }

    function deposit() external payable onlyOwner {
        entryPoint.depositTo{value: msg.value}(address(this));
    }

    function withdraw(uint256 amount) external onlyOwner {
        entryPoint.withdrawTo(payable(owner()), amount);
    }

    function addStake(uint32 unstakeDelay) external payable onlyOwner {
        entryPoint.addStake{value: msg.value}(unstakeDelay);
    }

    receive() external payable {}
}