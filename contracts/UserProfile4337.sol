// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import "@account-abstraction/contracts/interfaces/IEntryPoint.sol";
import "@account-abstraction/contracts/interfaces/PackedUserOperation.sol";

/**
 * @title UserProfile4337 - 4337 Smart Wallet with Profile Data (v0.8)
 * @dev Compatible with EntryPoint 0x4337084D9E255Ff0702461CF8895CE9E3b5Ff108
 */
contract UserProfile4337 {
    // ============ 4337 CORE ============
    IEntryPoint private immutable _entryPoint;
    address public owner;

    // ============ PROFILE DATA ============
    struct Profile {
        string nickname;
        string bio;
        string storjUrl;
        uint256 pictureId;
        uint256 updatedAt;
    }
    Profile public profile;

    // ============ EVENTS ============
    event ProfileUpdated(string nickname, uint256 pictureId, uint256 timestamp);
    event NicknameChanged(string oldNickname, string newNickname);
    event BioChanged(string newBio);

    // ============ CONSTRUCTOR ============
    constructor(IEntryPoint entryPoint_, address owner_) {
        _entryPoint = entryPoint_;
        owner = owner_;
    }

    // ============ 4337 REQUIRED FUNCTIONS ============

    /**
     * @dev Validate a PackedUserOperation (v0.8 EntryPoint)
     */
    function validateUserOp(
        PackedUserOperation calldata userOp,
        bytes32 userOpHash,
        uint256 missingAccountFunds
    ) external returns (uint256 validationData) {
        require(msg.sender == address(_entryPoint), "Only EntryPoint");
        require(userOp.sender == address(this), "Not this account");

        // Simple signature check for v0.8: first 20 bytes = owner
        bytes calldata signature = userOp.signature;
        require(signature.length >= 20, "Signature too short");
        address recovered = address(bytes20(signature[0:20]));
        require(recovered == owner, "Invalid signature");

        // Pay gas if needed
        if (missingAccountFunds > 0) {
            (bool success,) = payable(msg.sender).call{value: missingAccountFunds}("");
            require(success, "Failed to pay missing funds");
        }

        return 0; // Validation successful
    }

    /**
     * @dev Execute a transaction (4337 required)
     */
    function execute(address dest, uint256 value, bytes calldata func) external {
        require(msg.sender == owner, "Not owner");
        _call(dest, value, func);
    }

    /**
     * @dev Execute batch transactions
     */
    function executeBatch(address[] calldata dest, uint256[] calldata value, bytes[] calldata func) external {
        require(msg.sender == owner, "Not owner");
        require(dest.length == value.length && dest.length == func.length, "Array length mismatch");

        for (uint256 i = 0; i < dest.length; i++) {
            _call(dest[i], value[i], func[i]);
        }
    }

    // ============ PROFILE FUNCTIONS ============

    /**
     * @dev Set full profile (owner only)
     */
    function setProfile(
        string memory nickname,
        string memory bio,
        string memory storjUrl,
        uint256 pictureId
    ) external {
        require(msg.sender == owner, "Not owner");

        string memory oldNickname = profile.nickname;
        if (bytes(oldNickname).length > 0 &&
            keccak256(bytes(oldNickname)) != keccak256(bytes(nickname))) {
            emit NicknameChanged(oldNickname, nickname);
        }

        profile = Profile({
            nickname: nickname,
            bio: bio,
            storjUrl: storjUrl,
            pictureId: pictureId,
            updatedAt: block.timestamp
        });

        emit ProfileUpdated(nickname, pictureId, block.timestamp);
    }

    /**
     * @dev Update nickname (owner only)
     */
    function setNickname(string memory nickname) external {
        require(msg.sender == owner, "Not owner");
        string memory oldNickname = profile.nickname;
        profile.nickname = nickname;
        profile.updatedAt = block.timestamp;
        emit NicknameChanged(oldNickname, nickname);
        emit ProfileUpdated(nickname, profile.pictureId, block.timestamp);
    }

    /**
     * @dev Update bio (owner only)
     */
    function setBio(string memory bio) external {
        require(msg.sender == owner, "Not owner");
        profile.bio = bio;
        profile.updatedAt = block.timestamp;
        emit BioChanged(bio);
    }

    /**
     * @dev Update Storj URL (owner only)
     */
    function setStorjUrl(string memory storjUrl) external {
        require(msg.sender == owner, "Not owner");
        profile.storjUrl = storjUrl;
        profile.updatedAt = block.timestamp;
    }

    /**
     * @dev Update profile picture (owner only)
     */
    function setProfilePicture(uint256 pictureId) external {
        require(msg.sender == owner, "Not owner");
        require(pictureId >= 1 && pictureId <= 5, "Invalid picture ID");
        profile.pictureId = pictureId;
        profile.updatedAt = block.timestamp;
        emit ProfileUpdated(profile.nickname, pictureId, block.timestamp);
    }

    // ============ INTERNAL ============

    function _call(address target, uint256 value, bytes memory data) internal {
        (bool success, bytes memory result) = target.call{value: value}(data);
        if (!success) {
            assembly {
                revert(add(result, 32), mload(result))
            }
        }
    }

    // ============ UTILITY ============

    /**
     * @dev Get entry point address
     */
    function entryPoint() public view returns (IEntryPoint) {
        return _entryPoint;
    }

    /**
     * @dev Check if profile exists
     */
    function hasProfile() public view returns (bool) {
        return bytes(profile.nickname).length > 0;
    }

    /**
     * @dev Validate nickname (public helper)
     */
    function isValidNickname(string memory nickname) public pure returns (bool) {
        bytes memory b = bytes(nickname);
        if (b.length < 3 || b.length > 20) return false;

        for (uint256 i = 0; i < b.length; i++) {
            bytes1 char = b[i];
            if (!(
                (char >= 0x30 && char <= 0x39) || // 0-9
                (char >= 0x41 && char <= 0x5A) || // A-Z
                (char >= 0x61 && char <= 0x7A) || // a-z
                char == 0x5F || // _
                char == 0x2D || // -
                char == 0x2E    // .
            )) {
                return false;
            }
        }
        return true;
    }

    /**
     * @dev Receive ETH
     */
    receive() external payable {}

    /**
     * @dev Withdraw ETH (owner only)
     */
    function withdraw(uint256 amount) external {
        require(msg.sender == owner, "Not owner");
        payable(owner).transfer(amount);
    }
}