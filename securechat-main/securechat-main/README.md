SecureChat

SecureChat is a Web3-powered emotional support & community app:

Personal chat** with an AI listener
Community posts** stored on-chain as IPFS CIDs
Wallet-based auth** (nonce + signature + JWT)
Preference contract** to control personal / anonymous modes

This repo is a mono-repo with **contracts + backend + frontend**.


🧱 Tech Stack

Solidity + Hardhat** – smart contracts on Sepolia
Ethers.js** – contract interaction (backend + frontend)
Node.js + Express** – auth + API backend
React + Vite** – simple test frontend
web3.storage** – IPFS storage for messages


📂 Repo Structure

text
securechat/
  secure-chat-chain/      # Solidity contracts + Hardhat
  secure-chat-backend/    # Node/Express backend (auth + prefs + posts + IPFS)
  secure-chat-frontend/   # React/Vite frontend (wallet login, prefs, community posts)


1. Clone the repo
git clone https://github.com/vaishnavisingh095/securechat.git
cd securechat

2. Environment Setup (.env files)

⚠️ Very important:
Each person must create their own .env files locally.
Never commit your .env files or private keys.

2.1 Contracts (.env in secure-chat-chain/)

Create:

cd secure-chat-chain
nano .env


Paste this template:

SEPOLIA_RPC_URL="https://eth-sepolia.g.alchemy.com/v2/YOUR_ALCHEMY_KEY"
PRIVATE_KEY="0xyour_wallet_private_key"


SEPOLIA_RPC_URL → from your own Alchemy/Infura project

PRIVATE_KEY → the private key of the wallet you want to deploy/test with
(export from MetaMask, do not share)



2.2 Backend (.env in secure-chat-backend/)

Create:

cd ../secure-chat-backend
nano .env


Paste this template:

PORT=4000

SEPOLIA_RPC_URL="https://eth-sepolia.g.alchemy.com/v2/YOUR_ALCHEMY_KEY"
PRIVATE_KEY="0xyour_wallet_private_key"

# Already-deployed contracts on Sepolia (from the original deploy)
IDENTITY_PREFS_ADDRESS="0x61f7A766B6860aE0831866fB9522b840c6cBF7AF"
COMMUNITY_POSTS_ADDRESS="0x7DeD466fc364D1E6A0cf435d95632967202Beaa2"

# JWT signing secret (choose any long random string)
JWT_SECRET="some-long-random-secret-string"

# web3.storage token for IPFS uploads
WEB3_STORAGE_TOKEN="your_web3_storage_api_token"


Notes:

You can keep the contract addresses as-is to use the same Sepolia deployment
(or redeploy your own and update them).

WEB3_STORAGE_TOKEN → get it from https://web3.storage
 (create an API token).

2.3 Frontend (optional .env in secure-chat-frontend/)

By default the frontend talks to http://localhost:4000.
If you want it configurable, you can create:

cd ../secure-chat-frontend
nano .env

VITE_API_URL="http://localhost:4000"


And in the code, API_URL is read from import.meta.env.VITE_API_URL.

3. Install Dependencies

From the repo root:

cd secure-chat-chain
npm install

cd ../secure-chat-backend
npm install

cd ../secure-chat-frontend
npm install

4. Running the Project
4.1 Run the backend (auth + prefs + posts + IPFS)
cd secure-chat-backend
node index.js


You should see:

Auth backend running on http://localhost:4000


This exposes:

GET /auth/nonce

POST /auth/verify

GET /prefs

POST /prefs

GET /posts

POST /posts

POST /ipfs/upload

All protected routes (/prefs, /posts, /ipfs/upload) require a JWT in
Authorization: Bearer <token>.

4.2 Run the frontend

Open another terminal:

cd securechat/secure-chat-frontend
npm run dev


You’ll see something like:

VITE v7.x.x  ready

  ➜  Local:   http://localhost:5173/


Open that URL in your browser.

5. Basic User Flow (what your friend can do)

Connect Wallet & Login

Frontend connects MetaMask

Calls GET /auth/nonce?address=...

Signs the nonce with the wallet

Sends to POST /auth/verify

Receives a JWT, stored in localStorage

Set Preferences

Frontend calls GET /prefs with Authorization: Bearer <token>

Shows:

allowPersonal

allowAnonymous

On save → POST /prefs (backend writes to IdentityPrefs contract)

Create Community Posts

User types a message + handle

Frontend calls POST /ipfs/upload with { content: { message, handle, ... } }

Backend uploads JSON to IPFS via web3.storage → returns a cid

Frontend then calls POST /posts with { cid, handle }

Backend calls CommunityPosts.createPseudonymousPost(cid, handle) on Sepolia

Frontend displays posts list from GET /posts

Anonymous ZK posts (Semaphore) & full encryption are planned as Phase 2 and are not required for this basic setup.

6. Contracts (optional: for people who want to redeploy)
cd secure-chat-chain

# Compile
npx hardhat compile

# Run tests
npx hardhat test

# Deploy to Sepolia
npx hardhat run scripts/deploy.js --network sepolia


After redeploying, update the new addresses in:

IDENTITY_PREFS_ADDRESS="NEW_ADDRESS"
COMMUNITY_POSTS_ADDRESS="NEW_ADDRESS"


inside secure-chat-backend/.env.

7. Safety Notes

Never commit .env files or private keys.

Always use testnet (Sepolia) only.

If you fork this repo, update the README with your own contract addresses.
