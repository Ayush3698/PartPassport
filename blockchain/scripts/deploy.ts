import { artifacts, ethers } from "hardhat";
import fs from "fs/promises";
import path from "path";

async function main() {
  const [deployer] = await ethers.getSigners();
  const network = await ethers.provider.getNetwork();

  console.log("Deploying PartPassport...");
  console.log("Deployer:", deployer.address);
  console.log("Network:", network.name, `(chainId: ${network.chainId})`);

  const PartPassport = await ethers.getContractFactory("PartPassport");
  const contract = await PartPassport.deploy();
  await contract.waitForDeployment();

  const address = await contract.getAddress();
  const deploymentTx = contract.deploymentTransaction();
  const txHash = deploymentTx?.hash ?? null;

  console.log("PartPassport deployed to:", address);
  if (txHash) console.log("Deployment tx:", txHash);

  // Save deployment info (address + metadata) for the app/backend.
  const deploymentsDir = path.join(__dirname, "..", "deployments");
  await fs.mkdir(deploymentsDir, { recursive: true });

  const deploymentInfo = {
    contractName: "PartPassport",
    address,
    chainId: Number(network.chainId),
    network: network.name,
    deployer: deployer.address,
    txHash,
    deployedAt: new Date().toISOString(),
  };

  const networkFile = path.join(deploymentsDir, `${network.name}.json`);
  const latestFile = path.join(deploymentsDir, "latest.json");
  await fs.writeFile(networkFile, JSON.stringify(deploymentInfo, null, 2));
  await fs.writeFile(latestFile, JSON.stringify(deploymentInfo, null, 2));
  console.log("Saved deployment info to:", networkFile);

  // Export a usable ABI for the application.
  const artifact = await artifacts.readArtifact("PartPassport");
  const abiDir = path.join(__dirname, "..", "abi");
  await fs.mkdir(abiDir, { recursive: true });

  const abiPayload = {
    contractName: artifact.contractName,
    abi: artifact.abi,
  };
  const abiFile = path.join(abiDir, "PartPassport.json");
  const deploymentsAbiFile = path.join(deploymentsDir, "PartPassport.abi.json");
  await fs.writeFile(abiFile, JSON.stringify(abiPayload, null, 2));
  await fs.writeFile(deploymentsAbiFile, JSON.stringify(abiPayload, null, 2));
  console.log("Saved ABI to:", abiFile);

  console.log("\nNext steps:");
  console.log(`  - Set CONTRACT_ADDRESS=${address} in backend/.env`);
  console.log("  - Backend can import the ABI from blockchain/abi/PartPassport.json");
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
