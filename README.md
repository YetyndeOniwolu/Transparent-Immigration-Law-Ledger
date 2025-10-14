# Transparent Immigration Law Ledger (TILL)

## Overview

**Transparent Immigration Law Ledger (TILL)** is a Web3 project built on the Stacks blockchain using Clarity smart contracts. It provides a decentralized, immutable, and transparent system for logging updates to immigration laws. This solves real-world problems such as:

- **Lack of Transparency**: Traditional systems often hide or retroactively alter law changes, leading to public distrust and misinformation.
- **Corruption and Tampering**: Centralized databases can be manipulated by authorities without accountability.
- **Accessibility Issues**: Citizens, immigrants, lawyers, and NGOs struggle to track historical changes, making compliance and advocacy difficult.
- **Auditing Challenges**: No easy way to verify the evolution of laws over time, which hinders legal research and policy analysis.
- **Global Coordination**: In multi-jurisdictional scenarios (e.g., international treaties), ensuring all parties see the same version of updates is crucial.

By leveraging blockchain, TILL ensures all updates are timestamped, verifiable, and publicly accessible. Authorized entities (e.g., government officials) can propose and log changes, while the public can query the full history. This fosters trust, reduces disputes, and enables better-informed decision-making.

The project involves **6 core smart contracts** written in Clarity, focusing on access control, data storage, logging, proposals, voting, and querying. It integrates with Stacks' Bitcoin-anchored security for immutability.

## Key Features

- **Immutable Logging**: Every update to immigration laws is recorded on-chain with hashes for verification.
- **Role-Based Access**: Only authorized users (e.g., admins) can propose changes; others can view.
- **Proposal and Voting**: Changes go through a proposal system with optional community or stakeholder voting.
- **Historical Queries**: Users can fetch the full audit trail of any law.
- **Event Emissions**: Smart contracts emit events for off-chain notifications (e.g., via dApps or oracles).
- **Decentralized Storage**: Laws and updates stored on-chain for permanence.

## Tech Stack

- **Blockchain**: Stacks (Layer-1 for Bitcoin).
- **Smart Contract Language**: Clarity (secure, decidable language for predictable execution).
- **Frontend (Suggested)**: A React dApp for interacting with contracts (not included in this repo; build separately).
- **Tools**: Hiro's Clarinet for testing, Stacks.js for integration.

## Smart Contracts

The project consists of 6 solid Clarity smart contracts, each handling a specific aspect for modularity and security. All contracts are designed with read-only functions for public access and private functions for restricted operations.

1. **AccessControl.clar**  
   Manages roles and permissions.  
   - Defines roles: Admin (can propose updates), Viewer (read-only), Validator (for voting).  
   - Functions: `assign-role`, `revoke-role`, `has-role` (read-only).  
   - Ensures only authorized principals can interact with sensitive functions in other contracts.

2. **LawRegistry.clar**  
   Stores the current state of immigration laws.  
   - Maps law IDs (e.g., "Visa-Act-2025") to their latest text/content (as strings or hashed blobs).  
   - Functions: `get-law` (read-only), `update-law` (private, called by UpdateLog).  
   - Uses Clarity's maps for efficient storage.

3. **UpdateLog.clar**  
   Maintains an immutable log of all changes.  
   - Appends updates with timestamps, proposer, and change details (diff or full text).  
   - Functions: `log-update` (restricted), `get-log-by-law-id` (read-only, returns list of updates).  
   - Emits events for each log entry to notify subscribers.

4. **ProposalSystem.clar**  
   Handles proposal creation for law changes.  
   - Proposals include description, target law ID, new content, and expiration time.  
   - Functions: `create-proposal`, `get-proposal` (read-only), `approve-proposal` (links to voting).  
   - Integrates with AccessControl to restrict proposers.

5. **VotingMechanism.clar**  
   Enables voting on proposals (e.g., by stakeholders or token holders).  
   - Tracks votes (yes/no) per proposal; requires quorum for approval.  
   - Functions: `vote-on-proposal`, `tally-votes` (read-only), `execute-approved-proposal` (triggers UpdateLog).  
   - Uses STX tokens or a governance token for weighted voting.

6. **AuditTrail.clar**  
   Provides advanced querying for historical data.  
   - Aggregates data from LawRegistry and UpdateLog for full trails.  
   - Functions: `get-full-history` (read-only, paginated), `verify-update-hash` (checks integrity).  
   - Optimized for off-chain indexing while keeping core logic on-chain.

## Deployment and Usage

### Prerequisites
- Install Clarinet: `cargo install clarinet`.
- Stacks wallet for testnet/mainnet deployment.

### Setup
1. Clone the repo: `<this-repo>`.
2. Navigate to the project: `cd till`.
3. Initialize Clarinet: `clarinet new .` (if not already set up).
4. Add contracts to `contracts/` directory.
5. Test: `clarinet test`.
6. Deploy to testnet: Use Clarinet or Hiro's tools.

### Example Interaction (via Console or dApp)
- Admin proposes a change: Call `ProposalSystem::create-proposal`.
- Validators vote: Call `VotingMechanism::vote-on-proposal`.
- If approved, log it: Auto-triggers `UpdateLog::log-update` and updates `LawRegistry`.
- Public query: Call `AuditTrail::get-full-history` for a law ID.

## Security Considerations
- **Clarity's Safety**: No reentrancy or overflow issues due to language design.
- **Access Controls**: All mutative functions guarded by `AccessControl`.
- **Audits**: Recommend third-party audit before mainnet.
- **Rate Limiting**: Built-in via Stacks' PoX consensus.
- **Data Size**: Laws stored as hashes; full texts off-chain via IPFS if needed (future extension).

## Future Enhancements
- Integrate oracles (e.g., Chainlink on Stacks) for auto-fetching official updates.
- Governance token for decentralized control.
- Multi-jurisdiction support (e.g., per-country law registries).
- dApp frontend for user-friendly access.

## License
MIT License. See `LICENSE` for details.