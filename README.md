# PartPassport

**Blockchain-Based Vehicle Repair and Spare Parts Verification System**

PartPassport is a full-stack platform for recording vehicle repairs and spare-part installations and anchoring their proof on an Ethereum-compatible blockchain. It helps vehicle owners, workshops, insurers, and buyers verify that a part is genuine and that service history has not been tampered with.

## What it does

- **Tamper-proof records** – repair/part records are registered on-chain via a Solidity smart contract.
- **QR verification** – each part can be verified through a QR code that points to the verification page.
- **Workshop authorization** – only authorized workshops (or the contract owner) can register records on-chain.
- **Operational dashboard** – a React dashboard shows API/DB/chain status and recent records.

## Tech stack

| Layer | Technology |
|---|---|
| Frontend | React 18, Vite, TypeScript, React Router, Lucide React, qrcode.react |
| Backend | Node.js, Express, TypeScript, MongoDB, Mongoose, Ethers.js v6 |
| Blockchain | Solidity ^0.8.24, Hardhat, Ethers.js v6, Hardhat Toolbox |
| Wallet | MetaMask (browser) |
| Local chain | Hardhat local Ethereum network |

## Project structure

```text
PartPassport/
├── frontend/                 # React + Vite + TypeScript app
│   ├── public/
│   ├── src/
│   │   ├── components/       # Layout, shared UI
│   │   ├── pages/            # Dashboard, VerifyPart, Records
│   │   ├── lib/              # Frontend config/helpers
│   │   ├── App.tsx
│   │   ├── main.tsx
│   │   └── index.css
│   ├── .env.example
│   ├── package.json
│   └── vite.config.ts
├── backend/                  # Node + Express + TypeScript API
│   ├── src/
│   │   ├── config/           # env loading, DB connection
│   │   ├── controllers/      # request handlers
│   │   ├── middleware/       # error handling
│   │   ├── models/           # Mongoose models
│   │   ├── routes/           # Express routes
│   │   ├── services/         # blockchain/service integrations
│   │   ├── app.ts
│   │   └── server.ts
│   ├── .env.example
│   ├── package.json
│   └── tsconfig.json
├── blockchain/               # Solidity + Hardhat
│   ├── contracts/            # PartPassport.sol
│   ├── scripts/              # deploy script
│   ├── test/                 # contract tests
│   ├── .env.example
│   ├── hardhat.config.ts
│   ├── package.json
│   └── tsconfig.json
├── .gitignore
└── README.md
```

## Prerequisites

- **Node.js** 18+ (tested with Node 22) and **npm**
- **MongoDB** running locally (or a MongoDB Atlas URI)
- **MetaMask** browser extension (for wallet connection on the frontend)
- (Optional) A code editor with TypeScript support

## Setup

Each app is independent. Install dependencies in each folder.

### 1. Blockchain (Hardhat)

```bash
cd blockchain
npm install
cp .env.example .env        # optional; defaults work for local use
npm run build               # compile contracts
npm test                    # run contract tests
```

Start a local node (in a separate terminal):

```bash
cd blockchain
npm run node
```

Deploy the contract to the local node (in another terminal):

```bash
cd blockchain
npm run deploy:local
```

Copy the deployed contract address and set it as `CONTRACT_ADDRESS` in `backend/.env` (and optionally `VITE_CONTRACT_ADDRESS` in `frontend/.env`).

### 2. Backend (Express API)

```bash
cd backend
npm install
cp .env.example .env
# Edit .env if your MongoDB URI / ports differ
npm run dev
```

The API starts on `http://localhost:5000` by default.

- Health check: `GET http://localhost:5000/api/health`

### 3. Frontend (React)

```bash
cd frontend
npm install
cp .env.example .env
npm run dev
```

The app starts on `http://localhost:5173` by default.

## Environment variables

### `frontend/.env`

| Variable | Description | Default |
|---|---|---|
| `VITE_API_URL` | Backend base URL | `http://localhost:5000` |
| `VITE_CHAIN_ID` | Expected chain ID | `31337` |
| `VITE_CONTRACT_ADDRESS` | Deployed PartPassport contract address | *(empty)* |

### `backend/.env`

| Variable | Description | Default |
|---|---|---|
| `PORT` | API port | `5000` |
| `NODE_ENV` | Environment | `development` |
| `MONGODB_URI` | MongoDB connection string | `mongodb://localhost:27017/partpassport` |
| `BLOCKCHAIN_RPC_URL` | JSON-RPC endpoint | `http://127.0.0.1:8545` |
| `CONTRACT_ADDRESS` | Deployed contract address | *(empty)* |
| `CLIENT_ORIGIN` | Allowed CORS origin | `http://localhost:5173` |

The backend does **not** hold or expose private keys. Transactions are submitted by the React app through MetaMask; the backend only reads chain state and stores returned transaction metadata.

### `blockchain/.env`

| Variable | Description | Default |
|---|---|---|
| `LOCAL_RPC_URL` | Local RPC URL | `http://127.0.0.1:8545` |
| `DEPLOYER_PRIVATE_KEY` | Deployer key for non-local networks (**never commit**) | *(empty)* |

> **Security:** Never put private keys or database credentials in frontend code. The frontend only uses `VITE_*` public values. Real secrets belong in backend/blockchain `.env` files (which are gitignored).

## Available scripts

### Frontend (`frontend/`)
- `npm run dev` – start Vite dev server
- `npm run build` – typecheck + production build
- `npm run preview` – preview production build
- `npm run typecheck` – TypeScript check

### Backend (`backend/`)
- `npm run dev` – start API with hot reload (tsx watch)
- `npm run build` – compile TypeScript to `dist/`
- `npm run start` – run compiled server
- `npm run typecheck` – TypeScript check
- `npm test` – integration tests (in-memory MongoDB + local Hardhat chain)

### Blockchain (`blockchain/`)
- `npm run build` – compile contracts
- `npm test` – run Hardhat tests
- `npm run node` – start local Hardhat node
- `npm run deploy:local` – deploy to localhost node
- `npm run clean` – clear Hardhat artifacts/cache

## Backend API

| Method | Endpoint | Purpose |
|---|---|---|
| `POST` | `/api/vehicles` | Register a vehicle and generate a unique `vehicleId` |
| `GET` | `/api/vehicles` | List vehicles |
| `GET` | `/api/vehicles/:id` | Fetch one vehicle by `vehicleId` |
| `GET` | `/api/vehicles/:id/repairs` | Fetch repair history for a vehicle |
| `POST` | `/api/repairs` | Create a repair, compute hashes, return `chainPayload` for MetaMask |
| `GET` | `/api/repairs/:id` | Fetch a repair by `repairId` |
| `GET` | `/api/repairs/:id/verify` | Recalculate hash and compare with the on-chain source of truth |
| `PATCH` | `/api/repairs/:id/chain-confirmation` | Save `transactionHash`, `blockNumber`, and `blockchainStatus` after MetaMask confirmation |
| `GET` | `/api/config/blockchain` | Contract address, chain ID, RPC URL, and ABI for the frontend |
| `GET` | `/api/health` | API, MongoDB, and blockchain health |
| `GET` | `/api/stats` | Dashboard counters and recent repairs |

### Hash flow

1. `POST /api/repairs` stores the repair in MongoDB and returns `chainPayload = { vehicleIdHash, repairIdHash, recordHash }`.
2. The React app submits those three `bytes32` values to `recordRepair(...)` via MetaMask.
3. After receipt, the app calls `PATCH /api/repairs/:id/chain-confirmation` with the transaction hash and block number.
4. `GET /api/repairs/:id/verify` **recalculates** the hash from the current MongoDB repair data, reads the original hash from the contract, and returns `VERIFIED`, `TAMPERED`, or `NOT_ON_CHAIN`.

The hash stored in MongoDB is only a convenience cache. The deployed contract is the source of truth. Transaction metadata (`transactionHash`, `blockNumber`, `blockchainStatus`) is deliberately excluded from the canonical hash payload.

## Smart contract (overview)

`PartPassport.sol` stores only **hashes** and wallet addresses on-chain:

- `recordRepair(vehicleIdHash, repairIdHash, recordHash)` – anchors a repair record.
- `getRepair(repairIdHash)` – reads the original anchored hashes.
- `repairExists(repairIdHash)` – checks whether a record exists.
- `repairCount()` – total anchored records.

No customer names, VINs, addresses, or part serials are written to the blockchain.

## Development notes

- The frontend includes a **Connect Wallet** button (MetaMask). It reads the injected provider; it does not expose private keys.
- The backend `/api/health` endpoint reports API, MongoDB, and blockchain connectivity status.
- The "Verify Part" and "Records" pages include demo/placeholder data and are ready to be wired to real API/contract calls.

## License

This project is provided for educational/OJT use.
