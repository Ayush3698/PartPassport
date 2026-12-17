import { expect } from "chai";
import { ethers } from "hardhat";
import { anyValue } from "@nomicfoundation/hardhat-chai-matchers/withArgs";
import { loadFixture, time } from "@nomicfoundation/hardhat-network-helpers";

describe("PartPassport", function () {
  async function deployFixture() {
    const [owner, garage, otherGarage] = await ethers.getSigners();
    const PartPassport = await ethers.getContractFactory("PartPassport");
    const contract = await PartPassport.deploy();
    await contract.waitForDeployment();

    const vehicleIdHash = ethers.keccak256(ethers.toUtf8Bytes("VIN-123456789"));
    const repairIdHash = ethers.keccak256(ethers.toUtf8Bytes("REPAIR-001"));
    const recordHash = ethers.keccak256(
      ethers.toUtf8Bytes(
        JSON.stringify({
          vin: "VIN-123456789",
          repairId: "REPAIR-001",
          description: "Replaced front brake pads",
          cost: 4500,
        })
      )
    );

    return {
      contract,
      owner,
      garage,
      otherGarage,
      vehicleIdHash,
      repairIdHash,
      recordHash,
    };
  }

  it("records a repair successfully", async function () {
    const { contract, garage, vehicleIdHash, repairIdHash, recordHash } =
      await loadFixture(deployFixture);

    await expect(
      contract.connect(garage).recordRepair(vehicleIdHash, repairIdHash, recordHash)
    ).to.not.be.reverted;

    expect(await contract.repairCount()).to.equal(1n);
    expect(await contract.repairExists(repairIdHash)).to.equal(true);
  });

  it("rejects duplicate repair IDs", async function () {
    const { contract, garage, vehicleIdHash, repairIdHash, recordHash } =
      await loadFixture(deployFixture);

    await contract.connect(garage).recordRepair(vehicleIdHash, repairIdHash, recordHash);

    await expect(
      contract.connect(garage).recordRepair(vehicleIdHash, repairIdHash, recordHash)
    ).to.be.revertedWith("Repair ID already exists");
  });

  it("stores the correct record hash and vehicle/repair hashes", async function () {
    const { contract, garage, vehicleIdHash, repairIdHash, recordHash } =
      await loadFixture(deployFixture);

    await contract.connect(garage).recordRepair(vehicleIdHash, repairIdHash, recordHash);
    const stored = await contract.getRepair(repairIdHash);

    expect(stored.vehicleIdHash).to.equal(vehicleIdHash);
    expect(stored.repairIdHash).to.equal(repairIdHash);
    expect(stored.recordHash).to.equal(recordHash);
  });

  it("stores the correct garage address (msg.sender)", async function () {
    const { contract, garage, otherGarage, vehicleIdHash, repairIdHash, recordHash } =
      await loadFixture(deployFixture);

    await contract.connect(garage).recordRepair(vehicleIdHash, repairIdHash, recordHash);
    const stored = await contract.getRepair(repairIdHash);

    expect(stored.garage).to.equal(garage.address);
    expect(stored.garage).to.not.equal(otherGarage.address);
  });

  it("stores the correct timestamp", async function () {
    const { contract, garage, vehicleIdHash, repairIdHash, recordHash } =
      await loadFixture(deployFixture);

    const tx = await contract.connect(garage).recordRepair(vehicleIdHash, repairIdHash, recordHash);
    await tx.wait();

    const latestBlock = await ethers.provider.getBlock("latest");
    const stored = await contract.getRepair(repairIdHash);

    expect(stored.timestamp).to.equal(BigInt(latestBlock!.timestamp));
    // Sanity check: timestamp is within a reasonable range of "now".
    const now = await time.latest();
    expect(stored.timestamp).to.equal(BigInt(now));
  });

  it("emits a RepairRecorded event with the expected arguments", async function () {
    const { contract, garage, vehicleIdHash, repairIdHash, recordHash } =
      await loadFixture(deployFixture);

    await expect(
      contract.connect(garage).recordRepair(vehicleIdHash, repairIdHash, recordHash)
    )
      .to.emit(contract, "RepairRecorded")
      .withArgs(vehicleIdHash, repairIdHash, recordHash, garage.address, anyValue);
  });

  it("reverts when reading a non-existent repair", async function () {
    const { contract, repairIdHash } = await loadFixture(deployFixture);

    await expect(contract.getRepair(repairIdHash)).to.be.revertedWith(
      "Repair record not found"
    );
  });

  it("rejects zero hashes", async function () {
    const { contract, garage, vehicleIdHash, repairIdHash, recordHash } =
      await loadFixture(deployFixture);
    const zero = ethers.ZeroHash;

    await expect(
      contract.connect(garage).recordRepair(zero, repairIdHash, recordHash)
    ).to.be.revertedWith("Vehicle ID hash required");

    await expect(
      contract.connect(garage).recordRepair(vehicleIdHash, zero, recordHash)
    ).to.be.revertedWith("Repair ID hash required");

    await expect(
      contract.connect(garage).recordRepair(vehicleIdHash, repairIdHash, zero)
    ).to.be.revertedWith("Record hash required");
  });
});
