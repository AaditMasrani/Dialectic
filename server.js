// server.js
require('dotenv').config();
const express = require('express');
const cors = require('cors');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json({ limit: '10mb' }));

async function requestGemini(frontendPayload) {
    const contents = frontendPayload.contents || (frontendPayload.messages || []).map(msg => ({
        role: msg.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: msg.content }]
    }));

    const cleanedPayload = {
        system_instruction: frontendPayload.system_instruction,
        contents,
        generationConfig: {
            ...frontendPayload.generationConfig,
            maxOutputTokens: Math.max(frontendPayload.generationConfig?.maxOutputTokens || 0, 1200),
            thinkingConfig: {
                thinkingBudget: 256
            }
        }
    };

    const modelName = frontendPayload.model || 'gemini-3.6-flash';
    const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': process.env.GEMINI_API_KEY
        },
        body: JSON.stringify(cleanedPayload)
    });

    const responseText = await response.text();
    if (!response.ok) {
        const error = new Error(`Gemini API rejected request with status ${response.status}`);
        error.status = response.status;
        error.details = responseText;
        throw error;
    }

    return JSON.parse(responseText);
}

async function proxyRequest(req, res) {
    try {
        res.json(await requestGemini(req.body));
    } catch (error) {
        console.error("Internal Proxy Server Error:", error);
        res.status(error.status || 500).json({ error: error.message, details: error.details });
    }
}

app.post('/api/chat', proxyRequest);
app.post('/api/spectator', proxyRequest);

app.listen(PORT, () => {
    console.log(`Gemini proxy running at http://localhost:${PORT}`);
});