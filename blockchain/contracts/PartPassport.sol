// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @title PartPassport
/// @notice Stores hashes of vehicle repair records on-chain so off-chain records can be verified for tampering.
/// @dev Only cryptographic hashes and wallet addresses are stored; no personal customer information is recorded.
contract PartPassport {
    struct RepairRecord {
        bytes32 vehicleIdHash;
        bytes32 repairIdHash;
        bytes32 recordHash;
        address garage;
        uint256 timestamp;
        bool exists;
    }

    /// @dev Repair records keyed by the repair ID hash.
    mapping(bytes32 => RepairRecord) private repairRecords;

    /// @notice Total number of repair records stored.
    uint256 public repairCount;

    /// @notice Emitted when a repair record hash is stored.
    /// @param vehicleIdHash Hash identifying the vehicle (no raw VIN/PII).
    /// @param repairIdHash Unique hash identifying the repair record.
    /// @param recordHash Hash of the off-chain repair record contents.
    /// @param garage Wallet address of the submitting garage.
    /// @param timestamp Block timestamp when the record was stored.
    event RepairRecorded(
        bytes32 indexed vehicleIdHash,
        bytes32 indexed repairIdHash,
        bytes32 recordHash,
        address indexed garage,
        uint256 timestamp
    );

    /// @notice Store a new repair record hash on-chain.
    /// @param vehicleIdHash Hash identifying the vehicle.
    /// @param repairIdHash Unique hash identifying the repair record.
    /// @param recordHash Hash of the off-chain repair record contents.
    function recordRepair(
        bytes32 vehicleIdHash,
        bytes32 repairIdHash,
        bytes32 recordHash
    ) external {
        require(vehicleIdHash != bytes32(0), "Vehicle ID hash required");
        require(repairIdHash != bytes32(0), "Repair ID hash required");
        require(recordHash != bytes32(0), "Record hash required");
        require(!repairRecords[repairIdHash].exists, "Repair ID already exists");

        repairRecords[repairIdHash] = RepairRecord({
            vehicleIdHash: vehicleIdHash,
            repairIdHash: repairIdHash,
            recordHash: recordHash,
            garage: msg.sender,
            timestamp: block.timestamp,
            exists: true
        });

        repairCount += 1;

        emit RepairRecorded(
            vehicleIdHash,
            repairIdHash,
            recordHash,
            msg.sender,
            block.timestamp
        );
    }

    /// @notice Retrieve a stored repair record by its repair ID hash.
    /// @param repairIdHash The unique repair ID hash.
    /// @return record The stored repair record.
    function getRepair(bytes32 repairIdHash) external view returns (RepairRecord memory record) {
        record = repairRecords[repairIdHash];
        require(record.exists, "Repair record not found");
        return record;
    }

    /// @notice Check whether a repair ID hash has already been recorded.
    /// @param repairIdHash The unique repair ID hash.
    /// @return True if the repair record exists.
    function repairExists(bytes32 repairIdHash) external view returns (bool) {
        return repairRecords[repairIdHash].exists;
    }
}
