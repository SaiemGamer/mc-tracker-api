const express = require('express');
const cors = require('cors');
const fetch = (...args) => import('node-fetch').then(({default: fetch}) => fetch(...args));

const app = express();
app.use(cors());

const PORT = process.env.PORT || 3000;

// Simple In-Memory Cache
const cache = new Map();
const CACHE_DURATION = 5 * 60 * 1000; 

// Top servers to scan
const TARGET_SERVERS = [
    { name: 'Hypixel', ip: 'mc.hypixel.net' },
    { name: 'PikaNetwork', ip: 'play.pika-network.net' },
    { name: 'Jartex', ip: 'top.jartex.fun' },
    { name: 'BlocksMC', ip: 'blocksmc.com' }
];

app.get('/api/track', async (req, res) => {
    const username = req.query.username;
    if (!username) return res.status(400).json({ error: "Username required" });

    if (cache.has(username.toLowerCase())) {
        const cached = cache.get(username.toLowerCase());
        if (Date.now() - cached.timestamp < CACHE_DURATION) return res.json(cached.data);
    }

    try {
        let playerData = { username: username, uuid: null, type: 'Cracked', onlineAt: null };

        // Check Mojang (Premium)
        const mojangRes = await fetch(`https://api.mojang.com/users/profiles/minecraft/${username}`);
        if (mojangRes.status === 200) {
            const data = await mojangRes.json();
            playerData.uuid = data.id;
            playerData.username = data.name;
            playerData.type = 'Premium';
        } else {
            // Check Ely.by (Cracked)
            const elyRes = await fetch(`https://skins.ely.by/api/profiles/${username}`);
            if (elyRes.ok) {
                const elyData = await elyRes.json();
                playerData.uuid = elyData.id || "00000000-0000-0000-0000-000000000000";
            } else {
                playerData.uuid = "00000000-0000-0000-0000-000000000000";
            }
        }

        // Live Server Scan
        const pings = TARGET_SERVERS.map(async (server) => {
            try {
                const statusRes = await fetch(`https://api.mcsrvstat.us/2/${server.ip}`);
                const status = await statusRes.json();
                if (status.players && status.players.list) {
                    if (status.players.list.some(p => p.toLowerCase() === username.toLowerCase())) return server.name;
                }
            } catch (e) {}
            return null;
        });

        const results = await Promise.all(pings);
        playerData.onlineAt = results.find(r => r !== null);

        cache.set(username.toLowerCase(), { timestamp: Date.now(), data: playerData });
        res.json(playerData);

    } catch (error) {
        res.status(500).json({ error: "API Error" });
    }
});

app.listen(PORT, () => console.log(`Server running on port ${PORT}`));
