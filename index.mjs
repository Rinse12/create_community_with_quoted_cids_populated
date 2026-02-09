// Multi-Quote Simulation Script
// Creates a subplebbit and publishes comments with various depths and quotedCids configurations
// Usage: node index.mjs [rpc-url]
// Default RPC: ws://localhost:9138

import Plebbit from "@plebbit/plebbit-js";

const RPC_URL = process.argv[2] || "ws://localhost:9138";

// Preset configurations matching the HTML simulation
const presets = {
    "small-shallow": { maxDepth: 2, branchFactor: 2, targetPosts: 5, description: "Basic tree" },
    "small-deep": { maxDepth: 5, branchFactor: 1, targetPosts: 8, description: "Linear chain" },
    "medium-balanced": { maxDepth: 4, branchFactor: 2, targetPosts: 25, description: "Moderate tree" },
    "large-shallow": { maxDepth: 2, branchFactor: 6, targetPosts: 50, description: "Wide & flat" },
    "large-deep": { maxDepth: 7, branchFactor: 2, targetPosts: 50, description: "Deep & narrow" },
    "huge-flat": { maxDepth: 1, branchFactor: 80, targetPosts: 80, description: "All direct replies" },
    "quote-heavy": { maxDepth: 3, branchFactor: 3, targetPosts: 15, description: "Many multi-quotes" },
    "single-chain": { maxDepth: 10, branchFactor: 1, targetPosts: 10, description: "Max depth chain" },
    "binary-tree": { maxDepth: 5, branchFactor: 2, targetPosts: 31, description: "Perfect binary" }
};

// Sample content for comments
const topics = [
    "I think TypeScript is the way to go",
    "JavaScript flexibility matters more",
    "What about the learning curve though?",
    "Performance should be our priority",
    "Maintainability is key here",
    "The team needs to weigh in",
    "Static typing prevents bugs",
    "Dynamic typing is more expressive",
    "We should run benchmarks first",
    "Documentation is important too",
    "Testing is easier with types",
    "Refactoring is safer with TS",
    "Consider the ecosystem",
    "Tooling support matters",
    "IDE experience is better with TS",
    "Bundle size could be an issue",
    "Let's prototype both approaches",
    "What do other teams use?",
    "Migration path is important",
    "Start with JS, add TS later?",
    "Full TS from day one",
    "Gradual adoption works well",
    "The compile step adds overhead",
    "Type inference helps a lot"
];

const authors = [
    "alice", "bob", "carol", "dave", "eve", "frank", "grace", "henry",
    "ivan", "julia", "kevin", "lisa", "mike", "nancy", "oscar", "paula"
];

const multiQuoteResponses = [
    "Both of you make good points",
    "I see merit in both arguments",
    "These perspectives are complementary",
    "Let me address each of these",
    "Interesting debate here",
    "You're both right in different ways"
];

let authorIndex = 0;
let topicIndex = 0;

function getNextAuthor() {
    return authors[authorIndex++ % authors.length];
}

function getNextTopic() {
    return topics[topicIndex++ % topics.length];
}

function getRandomMultiQuoteResponse() {
    return multiQuoteResponses[Math.floor(Math.random() * multiQuoteResponses.length)];
}

// Publish a comment and wait for challenge verification
async function publishComment({ plebbit, subplebbitAddress, parentCid, postCid, title, content, quotedCids }) {
    const signer = await plebbit.createSigner();
    const commentProps = {
        subplebbitAddress,
        author: { displayName: getNextAuthor() },
        content: content || getNextTopic(),
        signer,
        timestamp: Math.floor(Date.now() / 1000)
    };

    if (title) commentProps.title = title;
    if (parentCid) commentProps.parentCid = parentCid;
    if (postCid) commentProps.postCid = postCid;
    if (quotedCids && quotedCids.length > 0) commentProps.quotedCids = quotedCids;

    const comment = await plebbit.createComment(commentProps);

    return new Promise((resolve, reject) => {
        const timeout = setTimeout(() => {
            reject(new Error(`Publish timeout for comment`));
        }, 60000);

        comment.on("challengeverification", (verification) => {
            clearTimeout(timeout);
            if (verification.challengeSuccess) {
                resolve(comment);
            } else {
                reject(new Error(`Challenge failed: ${verification.reason}`));
            }
        });

        comment.on("error", (err) => {
            clearTimeout(timeout);
            reject(err);
        });

        comment.publish();
    });
}

// Build a comment tree following the preset configuration
async function buildCommentTree({ plebbit, subplebbitAddress, postCid, config }) {
    const comments = []; // All comments with their metadata
    const commentsByDepth = {}; // Group comments by depth for easy lookup

    // Initialize depth 0 with the post itself
    commentsByDepth[0] = [{ cid: postCid, depth: 0 }];

    let commentCount = 0;
    const { maxDepth, branchFactor, targetPosts } = config;

    // BFS-style tree building
    for (let depth = 1; depth <= maxDepth && commentCount < targetPosts; depth++) {
        commentsByDepth[depth] = [];
        const parentsAtPrevDepth = commentsByDepth[depth - 1] || [];

        for (const parent of parentsAtPrevDepth) {
            // Calculate how many children this parent should have
            // Reduce branching as we go deeper
            const childCount = Math.max(1, Math.floor(branchFactor * (1 - (depth - 1) / (maxDepth + 1))));
            const actualChildCount = Math.min(childCount, targetPosts - commentCount);

            for (let i = 0; i < actualChildCount && commentCount < targetPosts; i++) {
                const comment = await publishComment({
                    plebbit,
                    subplebbitAddress,
                    parentCid: parent.cid,
                    postCid,
                    content: getNextTopic()
                });

                const commentMeta = {
                    cid: comment.cid,
                    depth,
                    parentCid: parent.cid
                };

                comments.push(commentMeta);
                commentsByDepth[depth].push(commentMeta);
                commentCount++;

                console.log(`    Reply #${commentCount} (depth ${depth}): ${comment.cid}`);
            }
        }
    }

    return { comments, commentsByDepth };
}

// Add multi-quote replies to demonstrate quotedCids feature
async function addMultiQuoteReplies({ plebbit, subplebbitAddress, postCid, comments, commentsByDepth }) {
    const multiQuoteReplies = [];

    // Scenario 1: Quote 2 siblings (comments with same parent)
    const depth1Comments = commentsByDepth[1] || [];
    if (depth1Comments.length >= 2) {
        const siblings = depth1Comments.slice(0, 2);
        const quotedCids = siblings.map(c => c.cid);
        const reply = await publishComment({
            plebbit,
            subplebbitAddress,
            parentCid: postCid, // Reply to post
            postCid,
            content: `${getRandomMultiQuoteResponse()} - Quoting siblings. This comment has quotedCids defined on it, quoted comment IPFS cids: [${quotedCids.join(", ")}]`,
            quotedCids
        });
        multiQuoteReplies.push({ cid: reply.cid, quotedCids, scenario: "siblings" });
        console.log(`    Multi-quote (siblings) quoting [${quotedCids.join(", ")}]: ${reply.cid}`);
    }

    // Scenario 2: Quote comments at different depths
    const depthKeys = Object.keys(commentsByDepth).map(Number).filter(d => d > 0).sort();
    if (depthKeys.length >= 2) {
        const shallowComment = commentsByDepth[depthKeys[0]]?.[0];
        const deepComment = commentsByDepth[depthKeys[depthKeys.length - 1]]?.[0];
        if (shallowComment && deepComment && shallowComment.cid !== deepComment.cid) {
            const quotedCids = [shallowComment.cid, deepComment.cid];
            // Reply under the deeper comment's parent chain
            const reply = await publishComment({
                plebbit,
                subplebbitAddress,
                parentCid: deepComment.parentCid,
                postCid,
                content: `${getRandomMultiQuoteResponse()} - Quoting different depths. This comment has quotedCids defined on it, quoted comment IPFS cids: [${quotedCids.join(", ")}]`,
                quotedCids
            });
            multiQuoteReplies.push({ cid: reply.cid, quotedCids, scenario: "different-depths" });
            console.log(`    Multi-quote (different depths) quoting [${quotedCids.join(", ")}]: ${reply.cid}`);
        }
    }

    // Scenario 3: Quote first and last comments (extremes)
    if (comments.length >= 3) {
        const first = comments[0];
        const last = comments[comments.length - 1];
        const quotedCids = [first.cid, last.cid];
        const reply = await publishComment({
            plebbit,
            subplebbitAddress,
            parentCid: postCid,
            postCid,
            content: `${getRandomMultiQuoteResponse()} - Quoting extremes. This comment has quotedCids defined on it, quoted comment IPFS cids: [${quotedCids.join(", ")}]`,
            quotedCids
        });
        multiQuoteReplies.push({ cid: reply.cid, quotedCids, scenario: "extremes" });
        console.log(`    Multi-quote (extremes) quoting [${quotedCids.join(", ")}]: ${reply.cid}`);
    }

    // Scenario 4: Quote 3+ comments (heavy quoting)
    if (comments.length >= 4) {
        const quotedCids = comments.slice(0, 4).map(c => c.cid);
        const reply = await publishComment({
            plebbit,
            subplebbitAddress,
            parentCid: comments[0].parentCid,
            postCid,
            content: `${getRandomMultiQuoteResponse()} - Heavy quoting. This comment has quotedCids defined on it, quoted comment IPFS cids: [${quotedCids.join(", ")}]`,
            quotedCids
        });
        multiQuoteReplies.push({ cid: reply.cid, quotedCids, scenario: "heavy" });
        console.log(`    Multi-quote (heavy) quoting [${quotedCids.join(", ")}]: ${reply.cid}`);
    }

    return multiQuoteReplies;
}

// Process a single preset
async function processPreset({ plebbit, subplebbitAddress, presetName, config }) {
    console.log(`\n--- Preset: ${presetName} (${config.description}) ---`);

    // Create root post for this preset
    const post = await publishComment({
        plebbit,
        subplebbitAddress,
        title: `Preset: ${presetName}`,
        content: `This post demonstrates the "${presetName}" preset: ${config.description}. Target: ~${config.targetPosts} comments, max depth ${config.maxDepth}, branch factor ${config.branchFactor}.`
    });
    console.log(`  Post CID: ${post.cid}`);

    // Build comment tree
    const { comments, commentsByDepth } = await buildCommentTree({
        plebbit,
        subplebbitAddress,
        postCid: post.cid,
        config
    });

    // Add multi-quote replies
    const multiQuoteReplies = await addMultiQuoteReplies({
        plebbit,
        subplebbitAddress,
        postCid: post.cid,
        comments,
        commentsByDepth
    });

    return {
        presetName,
        postCid: post.cid,
        commentCount: comments.length,
        multiQuoteCount: multiQuoteReplies.length
    };
}

async function main() {
    console.log(`Connecting to RPC at ${RPC_URL}...`);

    const plebbit = await Plebbit({
        plebbitRpcClientsOptions: [RPC_URL]
    });

    console.log("Creating subplebbit with no challenges...");
    const sub = await plebbit.createSubplebbit();
    await sub.edit({ settings: { challenges: [] } });
    await sub.start();

    // Wait for first update
    await new Promise((resolve) => sub.once("update", resolve));

    console.log(`\nCreated subplebbit: ${sub.address}\n`);

    const results = [];
    let totalComments = 0;
    let totalMultiQuotes = 0;

    // Process each preset sequentially (posts could be parallel, but keeping simple for logging)
    for (const [presetName, config] of Object.entries(presets)) {
        // Reset counters for consistent content across presets
        authorIndex = 0;
        topicIndex = 0;

        const result = await processPreset({
            plebbit,
            subplebbitAddress: sub.address,
            presetName,
            config
        });

        results.push(result);
        totalComments += result.commentCount;
        totalMultiQuotes += result.multiQuoteCount;
    }

    // Print summary
    console.log("\n" + "=".repeat(60));
    console.log("SUMMARY");
    console.log("=".repeat(60));
    console.log(`Subplebbit address: ${sub.address}`);
    console.log(`Total presets: ${results.length}`);
    console.log(`Total comments: ${totalComments}`);
    console.log(`Total multi-quote replies: ${totalMultiQuotes}`);
    console.log("\nPer-preset breakdown:");
    for (const r of results) {
        console.log(`  ${r.presetName}: ${r.commentCount} comments, ${r.multiQuoteCount} multi-quotes, post=${r.postCid}`);
    }

    // Cleanup
    console.log("\nStopping subplebbit...");
    await sub.stop();
    await plebbit.destroy();

    console.log("\nDone!");
}

main().catch((err) => {
    console.error("Error:", err);
    process.exit(1);
});
