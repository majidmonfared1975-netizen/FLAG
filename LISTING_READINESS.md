# FLAG — Listing Readiness & Evidence Checklist

Last reviewed: 2026-12-13

This document records public, verifiable facts and remaining work. It is not a claim of approval or listing eligibility.

## Current verified project information

- Project: FLAG
- Symbol: FLAG
- Network: TON Mainnet
- Contract: `EQAmi6gtCv1mev3j8FPsYk4rYDlJRyqgoOz869zL5I0Z9oqY`
- Public repository: https://github.com/majidmonfared1975-netizen/FLAG
- Project website: https://majidmonfared1975-netizen.github.io/FLAG/
- Telegram community link supplied by the project: https://t.me/PRIZE_OF_FLAG
- Project stage: early development.
- Stated total supply: 1,000,000,000 FLAG.
- Planned community allocation: 100,000,000 FLAG. Actual distribution, wallet balances, and schedule must be substantiated on-chain before any application.

## Work completed in this repository

- [x] Public project repository.
- [x] Website source and public contract address.
- [x] Whitepaper and token information documents.
- [x] Distribution, security, roadmap, FAQ, and transparency documents.
- [x] Public Telegram community link.
- [x] Automated GitHub Actions checks for JSON validity and local website links.
- [x] Added `assets/FLAG-logo.svg` as a repository-hosted SVG reference to the confirmed official ImgBB logo.
- [ ] Original logo PNG binary still needs to be committed to `assets/FLAG-logo.png`; the SVG references the externally hosted PNG and is not a self-contained copy.
- [ ] Verify and publish the official Jetton metadata URI and image URL.
- [ ] Publish a public team/contact identity and a monitored contact method.
- [ ] Publish dated, evidence-backed project updates and working product/demo evidence.
- [ ] Publish verifiable holder/distribution statistics from an explorer; do not use self-reported screenshots as sole proof.
- [ ] Document liquidity pool address, DEX pair URL, pool depth, and trading history only after independently verifying them.
- [ ] Ensure token name, symbol, decimals, supply, mint/freeze/admin status, metadata, and contract are consistent across explorers and all project channels.
- [ ] Prepare an application evidence pack with direct explorer, DEX, website, repository, and official social URLs.

## Listing readiness: important distinction

A repository and website alone do not establish eligibility for a tracked market listing. CoinMarketCap's published tracked-listing guidance calls for a functional website and block explorer, public active trading on at least one supported exchange with material volume, and an identifiable project representative. It also evaluates trading activity, community engagement, progress, team transparency, product usefulness, and project longevity. Meeting criteria does not guarantee a listing.

Official guidance:
- CoinMarketCap listing criteria: https://support.coinmarketcap.com/hc/en-us/articles/360043659351-Listings-Criteria
- CoinMarketCap new-asset request form: https://support.coinmarketcap.com/hc/en-us/requests/new?ticket_form_id=360000493112

## Accuracy rules for future submissions

1. Never invent holder counts, volume, partnerships, exchange listings, team credentials, launch dates, or utility.
2. Do not describe planned utilities or a planned airdrop as live.
3. Link directly to verifiable on-chain records and market pairs.
4. Keep every public source consistent with the contract and token metadata.
5. Do not pay intermediaries who promise guaranteed verification or listings. Use official submission forms only.
6. Do not submit duplicate or spam applications.

## Outstanding evidence needed from the project owner

- The original logo PNG binary is not yet stored in this repository. `assets/FLAG-logo.svg` is a lightweight wrapper that references the confirmed external PNG; it depends on ImgBB remaining available. To make the logo fully self-hosted, commit the original binary as `assets/FLAG-logo.png`.
- Confirmation of official website URL and any additional official social accounts.
- Verified details of the liquidity pool and current DEX pair, if active.
- Confirmed supply and distribution evidence from the TON explorer.
- Public team/representative contact details intended for project inquiries.

## TON asset registry submission preparation (2026-12-13)

- [x] Prepared a draft metadata file at `ton-assets-submission/FLAG.yaml` using the public project website, Telegram link, direct PNG image URL, and the published Jetton master address.
- [x] Added `TON_ASSETS_SUBMISSION.md` with the upstream submission steps and evidence links.
- [ ] The draft has not yet been submitted to `tonkeeper/ton-assets`; it is not an approval or verification.
- [ ] The original logo PNG binary is still not stored in this repository.
- [ ] Confirm the upstream registry has no duplicate address immediately before opening a PR.

Tonviewer currently identifies the contract as an active `jetton_master` and displays a max supply of 1,000,000,000 FLAG. This is an explorer snapshot, not an audit or verification approval: https://tonviewer.com/EQAmi6gtCv1mev3j8FPsYk4rYDlJRyqgoOz869zL5I0Z9oqY
