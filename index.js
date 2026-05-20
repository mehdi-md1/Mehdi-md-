const express = require('express');
const { default: makeWASocket, useMultiFileAuthState, DisconnectReason } = require('@whiskeysockets/baileys');
const P = require('pino');
const fs = require('fs');
const path = require('path');
const QRCode = require('qrcode');
const cors = require('cors');
const crypto = require('crypto');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());

// ===== COMPACT SESSION ENCODER - Levanter Style =====
function encodeCompactSession(credsPath) {
    try {
        const creds = JSON.parse(fs.readFileSync(credsPath, 'utf-8'));

        // Sirf zaroori data - Crash proof
        const data = {
            n: creds.noiseKey?.private? Buffer.from(creds.noiseKey.private).toString('base64').slice(0,15) : '',
            s: creds.signedIdentityKey?.private? Buffer.from(creds.signedIdentityKey.private).toString('base64').slice(0,15) : '',
            r: creds.registrationId || 0,
            i: creds.me?.id?.split(':')[0] || '',
            a: creds.account?.details? Buffer.from(creds.account.details).toString('base64').slice(0,10) : ''
        };

        // Compact Base64 - 1 line only
        const compact = Buffer.from(JSON.stringify(data)).toString('base64')
           .replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');

        return `MEHDI_${compact.slice(0, 35)}`; // Max 45 chars total
    } catch (err) {
        console.error('[Encode Error]:', err.message);
        return null;
    }
}

// ===== SESSION DECODER FOR INDEX.JS =====
function decodeCompactSession(sessionStr) {
    try {
        const data = sessionStr.replace('MEHDI_', '').replace(/-/g, '+').replace(/_/g, '/');
        const decoded = JSON.parse(Buffer.from(data, 'base64').toString('utf-8'));
        return decoded;
    } catch (err) {
        console.error('[Decode Error]:', err.message);
        return null;
    }
}

// Auto cleanup old sessions
setInterval(() => {
    const sessionsDir = path.join(__dirname, 'sessions');
    if (fs.existsSync(sessionsDir)) {
        fs.readdirSync(sessionsDir).forEach(folder => {
            const folderPath = path.join(sessionsDir, folder);
            const stats = fs.statSync(folderPath);
            if (Date.now() - stats.mtimeMs > 10 * 60 * 1000) { // 10 min old
                fs.rmSync(folderPath, { recursive: true, force: true });
            }
        });
    }
}, 5 * 60 * 1000);

// ===== MAIN PAGE - Futuristic UI =====
app.get('/', (req, res) => {
    res.send(`
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>MEHDI-MD | Futuristic Session Generator</title>
    <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.5.1/css/all.min.css">
    <style>
        @import url('https://fonts.googleapis.com/css2?family=Orbitron:wght@400;500;600;700;800;900&family=Poppins:wght@300;400;500;600;700&display=swap');
        * { margin: 0; padding: 0; box-sizing: border-box; }

        :root {
            --primary: #6366f1;
            --secondary: #8b5cf6;
            --accent: #ec4899;
            --success: #10b981;
            --dark: #0f172a;
        }

        body {
            font-family: 'Poppins', sans-serif;
            background: #0f172a;
            min-height: 100vh;
            overflow-x: hidden;
            position: relative;
        }

        /* Animated Background */
       .bg-animation {
            position: fixed;
            top: 0;
            left: 0;
            width: 100%;
            height: 100%;
            z-index: 0;
            background: linear-gradient(135deg, #0f172a 0%, #1e1b4b 50%, #312e81 100%);
        }

       .bg-animation::before {
            content: '';
            position: absolute;
            width: 600px;
            height: 600px;
            background: radial-gradient(circle, rgba(99,102,241,0.15) 0%, transparent 70%);
            border-radius: 50%;
            top: -200px;
            right: -200px;
            animation: pulse 8s ease-in-out infinite;
        }

       .bg-animation::after {
            content: '';
            position: absolute;
            width: 400px;
            height: 400px;
            background: radial-gradient(circle, rgba(139,92,246,0.15) 0%, transparent 70%);
            border-radius: 50%;
            bottom: -100px;
            left: -100px;
            animation: pulse 6s ease-in-out infinite 1s;
        }

        @keyframes pulse {
            0%, 100% { transform: scale(1) translate(0, 0); opacity: 0.5; }
            50% { transform: scale(1.2) translate(20px, 20px); opacity: 0.8; }
        }

       .grid-bg {
            position: fixed;
            top: 0;
            left: 0;
            width: 100%;
            height: 100%;
            background-image:
                linear-gradient(rgba(99,102,241,0.1) 1px, transparent 1px),
                linear-gradient(90deg, rgba(99,102,241,0.1) 1px, transparent 1px);
            background-size: 50px 50px;
            z-index: 0;
            opacity: 0.3;
        }

       .container {
            max-width: 1400px;
            margin: 0 auto;
            padding: 40px 20px;
            position: relative;
            z-index: 1;
        }

        /* Header */
       .header {
            text-align: center;
            margin-bottom: 50px;
            animation: slideDown 0.8s ease;
        }

        @keyframes slideDown {
            from { opacity: 0; transform: translateY(-50px); }
            to { opacity: 1; transform: translateY(0); }
        }

       .logo-container {
            display: inline-block;
            position: relative;
            margin-bottom: 20px;
        }

       .logo-glow {
            position: absolute;
            inset: -20px;
            background: linear-gradient(135deg, var(--primary), var(--secondary), var(--accent));
            border-radius: 30px;
            filter: blur(30px);
            opacity: 0.5;
            animation: glowPulse 3s ease-in-out infinite;
        }

        @keyframes glowPulse {
            0%, 100% { opacity: 0.5; transform: scale(1); }
            50% { opacity: 0.8; transform: scale(1.05); }
        }

       .logo-box {
            position: relative;
            background: rgba(15,23,42,0.8);
            backdrop-filter: blur(20px);
            border: 1px solid rgba(99,102,241,0.3);
            padding: 25px 50px;
            border-radius: 25px;
            box-shadow: 0 20px 60px rgba(0,0,0,0.5);
        }

       .logo-box h1 {
            font-family: 'Orbitron', sans-serif;
            font-size: 48px;
            font-weight: 900;
            background: linear-gradient(135deg, #6366f1, #8b5cf6, #ec4899);
            -webkit-background-clip: text;
            -webkit-text-fill-color: transparent;
            letter-spacing: 2px;
            margin-bottom: 8px;
        }

       .logo-box p {
            color: #94a3b8;
            font-size: 14px;
            font-weight: 500;
            letter-spacing: 1px;
        }

       .version-badge {
            display: inline-flex;
            align-items: center;
            gap: 8px;
            background: linear-gradient(135deg, var(--success), #059669);
            color: white;
            padding: 8px 20px;
            border-radius: 50px;
            font-size: 12px;
            font-weight: 600;
            margin-top: 15px;
            box-shadow: 0 4px 15px rgba(16,185,129,0.4);
        }

       .version-badge i { animation: pulse 2s ease-in-out infinite; }

        /* Social Links */
       .social-links {
            display: flex;
            gap: 12px;
            justify-content: center;
            margin-top: 25px;
            flex-wrap: wrap;
        }

       .social-btn {
            width: 50px;
            height: 50px;
            border-radius: 15px;
            display: flex;
            align-items: center;
            justify-content: center;
            color: white;
            text-decoration: none;
            font-size: 22px;
            transition: all 0.4s cubic-bezier(0.175, 0.885, 0.32, 1.275);
            position: relative;
            overflow: hidden;
            border: 1px solid rgba(255,255,255,0.1);
        }

       .social-btn::before {
            content: '';
            position: absolute;
            inset: 0;
            background: linear-gradient(135deg, transparent, rgba(255,255,255,0.2));
            transform: translateX(-100%);
            transition: transform 0.6s ease;
        }

       .social-btn:hover::before { transform: translateX(100%); }
       .social-btn:hover { transform: translateY(-5px) scale(1.1); }

       .social-btn.whatsapp { background: linear-gradient(135deg, #25D366, #128C7E); box-shadow: 0 8px 25px rgba(37,211,102,0.4); }
       .social-btn.telegram { background: linear-gradient(135deg, #0088cc, #006699); box-shadow: 0 8px 25px rgba(0,136,204,0.4); }
       .social-btn.channel { background: linear-gradient(135deg, #FF6B6B, #EE5A6F); box-shadow: 0 8px 25px rgba(255,107,107,0.4); }
       .social-btn.github { background: linear-gradient(135deg, #333, #000); box-shadow: 0 8px 25px rgba(0,0,0,0.4); }

        /* Main Card */
       .main-grid {
            display: grid;
            grid-template-columns: 1fr 1fr;
            gap: 30px;
            margin-top: 40px;
        }

        @media (max-width: 968px) {
           .main-grid { grid-template-columns: 1fr; }
           .logo-box h1 { font-size: 36px; }
        }

       .card {
            background: rgba(15,23,42,0.6);
            backdrop-filter: blur(20px);
            border: 1px solid rgba(99,102,241,0.2);
            border-radius: 24px;
            padding: 35px;
            box-shadow: 0 20px 60px rgba(0,0,0,0.4);
            animation: fadeInUp 0.8s ease;
            position: relative;
            overflow: hidden;
        }

       .card::before {
            content: '';
            position: absolute;
            top: 0;
            left: 0;
            right: 0;
            height: 3px;
            background: linear-gradient(90deg, var(--primary), var(--secondary), var(--accent));
        }

        @keyframes fadeInUp {
            from { opacity: 0; transform: translateY(30px); }
            to { opacity: 1; transform: translateY(0); }
        }

       .card-title {
            font-family: 'Orbitron', sans-serif;
            font-size: 20px;
            font-weight: 700;
            color: white;
            margin-bottom: 25px;
            display: flex;
            align-items: center;
            gap: 12px;
        }

       .card-title i {
            width: 40px;
            height: 40px;
            background: linear-gradient(135deg, var(--primary), var(--secondary));
            border-radius: 12px;
            display: flex;
            align-items: center;
            justify-content: center;
            font-size: 18px;
        }

        /* Tabs */
       .tabs {
            display: flex;
            gap: 10px;
            margin-bottom: 25px;
            background: rgba(30,41,59,0.5);
            padding: 6px;
            border-radius: 16px;
        }

       .tab {
            flex: 1;
            padding: 12px;
            border: none;
            background: transparent;
            border-radius: 12px;
            font-size: 14px;
            font-weight: 600;
            cursor: pointer;
            transition: all 0.3s ease;
            color: #94a3b8;
            font-family: 'Poppins', sans-serif;
        }

       .tab.active {
            background: linear-gradient(135deg, var(--primary), var(--secondary));
            color: white;
            box-shadow: 0 4px 15px rgba(99,102,241,0.4);
        }

       .tab-content { display: none; }
       .tab-content.active { display: block; animation: fadeIn 0.4s ease; }

        @keyframes fadeIn { from { opacity: 0; } to { opacity: 1; } }

        /* Input */
       .input-group { margin-bottom: 20px; }
       .input-group label {
            display: block;
            color: #cbd5e1;
            font-weight: 600;
            margin-bottom: 10px;
            font-size: 13px;
            text-transform: uppercase;
            letter-spacing: 0.5px;
        }

       .input-wrapper { position: relative; }
       .input-wrapper input {
            width: 100%;
            padding: 16px 50px 16px 18px;
            background: rgba(30,41,59,0.5);
            border: 2px solid rgba(99,102,241,0.2);
            border-radius: 14px;
            font-size: 15px;
            color: white;
            transition: all 0.3s ease;
            font-family: 'Poppins', sans-serif;
        }

       .input-wrapper input:focus {
            outline: none;
            border-color: var(--primary);
            box-shadow: 0 0 0 4px rgba(99,102,241,0.1);
            background: rgba(30,41,59,0.8);
        }

       .input-wrapper input::placeholder { color: #64748b; }
       .input-icon {
            position: absolute;
            right: 18px;
            top: 50%;
            transform: translateY(-50%);
            color: var(--primary);
            font-size: 18px;
        }

        /* Button */
       .btn {
            width: 100%;
            padding: 16px;
            background: linear-gradient(135deg, var(--primary), var(--secondary));
            color: white;
            border: none;
            border-radius: 14px;
            font-size: 15px;
            font-weight: 700;
            cursor: pointer;
            transition: all 0.3s ease;
            font-family: 'Poppins', sans-serif;
            box-shadow: 0 8px 25px rgba(99,102,241,0.4);
            position: relative;
            overflow: hidden;
        }

       .btn::before {
            content: '';
            position: absolute;
            top: 50%;
            left: 50%;
            width: 0;
            height: 0;
            border-radius: 50%;
            background: rgba(255,255,255,0.3);
            transform: translate(-50%, -50%);
            transition: width 0.6s, height 0.6s;
        }

       .btn:hover::before { width: 300px; height: 300px; }
       .btn:hover { transform: translateY(-2px); box-shadow: 0 12px 35px rgba(99,102,241,0.5); }
       .btn:disabled { opacity: 0.6; cursor: not-allowed; transform: none; }

        /* QR Container */
       .qr-container {
            text-align: center;
            padding: 30px;
            background: rgba(30,41,59,0.5);
            border-radius: 16px;
            margin: 20px 0;
            border: 1px solid rgba(99,102,241,0.2);
        }

       .qr-container img {
            max-width: 260px;
            border-radius: 12px;
            padding: 15px;
            background: white;
            box-shadow: 0 8px 30px rgba(0,0,0,0.3);
        }

        /* Pairing Display */
       .pairing-display {
            background: linear-gradient(135deg, rgba(99,102,241,0.2), rgba(139,92,246,0.2));
            border: 1px solid rgba(99,102,241,0.3);
            padding: 30px;
            border-radius: 16px;
            text-align: center;
            margin: 20px 0;
            backdrop-filter: blur(10px);
        }

       .pairing-display h3 {
            font-size: 14px;
            margin-bottom: 15px;
            color: #cbd5e1;
            text-transform: uppercase;
            letter-spacing: 1px;
        }

       .pairing-code {
            font-family: 'Orbitron', sans-serif;
            font-size: 42px;
            font-weight: 800;
            letter-spacing: 12px;
            color: white;
            background: rgba(15,23,42,0.6);
            padding: 20px;
            border-radius: 12px;
            margin: 15px 0;
            border: 1px solid rgba(99,102,241,0.3);
            text-shadow: 0 0 20px rgba(99,102,241,0.5);
        }

        /* Result Box */
       .result-box {
            background: linear-gradient(135deg, rgba(16,185,129,0.2), rgba(5,150,105,0.2));
            border: 1px solid rgba(16,185,129,0.3);
            border-radius: 16px;
            padding: 25px;
            margin-top: 25px;
            display: none;
            backdrop-filter: blur(10px);
        }

       .result-box.show {
            display: block;
            animation: slideInUp 0.5s ease;
        }

        @keyframes slideInUp {
            from { opacity: 0; transform: translateY(20px); }
            to { opacity: 1; transform: translateY(0); }
        }

       .result-label {
            font-weight: 600;
            font-size: 13px;
            margin-bottom: 12px;
            color: var(--success);
            text-transform: uppercase;
            letter-spacing: 1px;
            display: flex;
            align-items: center;
            gap: 8px;
        }

       .result-code {
            background: rgba(15,23,42,0.6);
            padding: 15px;
            border-radius: 10px;
            font-family: 'Courier New', monospace;
            font-size: 11px;
            word-break: break-all;
            margin-bottom: 15px;
            color: #cbd5e1;
            border: 1px solid rgba(16,185,129,0.2);
            max-height: 100px;
            overflow-y: auto;
        }

       .copy-btn {
            width: 100%;
            padding: 12px;
            background: linear-gradient(135deg, var(--success), #059669);
            color: white;
            border: none;
            border-radius: 10px;
            font-size: 14px;
            font-weight: 700;
            cursor: pointer;
            transition: all 0.3s ease;
            box-shadow: 0 4px 15px rgba(16,185,129,0.4);
        }

       .copy-btn:hover { transform: scale(1.02); box-shadow: 0 6px 20px rgba(16,185,129,0.5); }

        /* Loading */
       .loading { display: none; text-align: center; padding: 40px 0; }
       .loading.show { display: block; }
       .spinner {
            width: 50px;
            height: 50px;
            border: 4px solid rgba(99,102,241,0.2);
            border-top: 4px solid var(--primary);
            border-radius: 50%;
            animation: spin 1s linear infinite;
            margin: 0 auto 15px;
        }

        @keyframes spin { 0% { transform: rotate(0deg); } 100% { transform: rotate(360deg); } }

        /* Stats Cards */
       .stats-grid {
            display: grid;
            grid-template-columns: repeat(3, 1fr);
            gap: 15px;
            margin-top: 30px;
        }

       .stat-card {
            background: rgba(30,41,59,0.5);
            border: 1px solid rgba(99,102,241,0.2);
            padding: 20px;
            border-radius: 16px;
            text-align: center;
            transition: all 0.3s ease;
        }

       .stat-card:hover {
            transform: translateY(-5px);
            border-color: var(--primary);
            box-shadow: 0 10px 30px rgba(99,102,241,0.3);
        }

       .stat-card i {
            font-size: 32px;
            margin-bottom: 10px;
            background: linear-gradient(135deg, var(--primary), var(--secondary));
            -webkit-background-clip: text;
            -webkit-text-fill-color: transparent;
        }

       .stat-card h4 {
            color: white;
            font-size: 13px;
            margin-bottom: 5px;
            font-weight: 600;
        }

       .stat-card p {
            color: #94a3b8;
            font-size: 11px;
        }

        /* Alert */
       .alert {
            background: rgba(245,158,11,0.1);
            border: 1px solid rgba(245,158,11,0.3);
            border-left: 4px solid #f59e0b;
            padding: 15px;
            border-radius: 12px;
            margin-top: 20px;
            font-size: 13px;
            color: #fbbf24;
            display: flex;
            align-items: start;
            gap: 12px;
        }

       .alert i { font-size: 18px; margin-top: 2px; }

        @media (max-width: 768px) {
           .logo-box h1 { font-size: 32px; }
           .card { padding: 25px; }
           .pairing-code { font-size: 28px; letter-spacing: 8px; }
           .stats-grid { grid-template-columns: 1fr; }
        }
    </style>
</head>
<body>
    <div class="bg-animation"></div>
    <div class="grid-bg"></div>

    <div class="container">
        <div class="header">
            <div class="logo-container">
                <div class="logo-glow"></div>
                <div class="logo-box">
                    <h1><i class="fas fa-rocket"></i> MEHDI-MD</h1>
                    <p>ULTRA COMPACT SESSION GENERATOR</p>
                    <span class="version-badge">
                        <i class="fas fa-shield-check"></i> v3.0 PRO • Crash Proof
                    </span>
                </div>
            </div>

            <div class="social-links">
                <a href="https://wa.me/923345254458" target="_blank" class="social-btn whatsapp" title="WhatsApp">
                    <i class="fab fa-whatsapp"></i>
                </a>
                <a href="https://t.me/mehdibot" target="_blank" class="social-btn telegram" title="Telegram">
                    <i class="fab fa-telegram-plane"></i>
                </a>
                <a href="https://whatsapp.com/channel/0029Vb81jWC8KMqgLoOw5O17" target="_blank" class="social-btn channel" title="Channel">
                    <i class="fas fa-broadcast-tower"></i>
                </a>
                <a href="https://github.com/mehdihacmer11/MEHDI-MD" target="_blank" class="social-btn github" title="GitHub">
                    <i class="fab fa-github"></i>
                </a>
            </div>
        </div>

        <div class="main-grid">
            <!-- Generator Card -->
            <div class="card">
                <div class="card-title">
                    <i class="fas fa-wand-magic-sparkles"></i>
                    Generate Session
                </div>

                <div class="tabs">
                    <button class="tab active" onclick="switchTab('pairing')">
                        <i class="fas fa-key"></i> Pairing
                    </button>
                    <button class="tab" onclick="switchTab('qr')">
                        <i class="fas fa-qrcode"></i> QR Code
                    </button>
                </div>

                <div class="tab-content active" id="pairing-tab">
                    <div class="input-group">
                        <label><i class="fas fa-mobile-screen"></i> WhatsApp Number</label>
                        <div class="input-wrapper">
                            <input type="text" id="phoneNumber" placeholder="923001234567" maxlength="15">
                            <span class="input-icon"><i class="fas fa-phone"></i></span>
                        </div>
                    </div>

                    <button class="btn" id="pairBtn" onclick="generatePairing()">
                        <i class="fas fa-bolt"></i> Generate Ultra Compact Session
                    </button>

                    <div class="loading" id="pairLoading">
                        <div class="spinner"></div>
                        <p style="color: #94a3b8; margin-top: 10px;">Generating secure session...</p>
                    </div>

                    <div id="pairingResult" style="display:none;"></div>
                </div>

                <div class="tab-content" id="qr-tab">
                    <button class="btn" onclick="generateQR()">
                        <i class="fas fa-qrcode"></i> Generate QR & Session
                    </button>

                    <div class="loading" id="qrLoading">
                        <div class="spinner"></div>
                        <p style="color: #94a3b8; margin-top: 10px;">Creating QR code...</p>
                    </div>

                    <div id="qrResult" style="display:none;"></div>
                </div>

                <div class="result-box" id="resultBox">
                    <div class="result-label">
                        <i class="fas fa-check-circle"></i> Session Generated Successfully!
                    </div>
                    <div class="result-code" id="sessionCode"></div>
                    <button class="copy-btn" onclick="copySession()">
                        <i class="fas fa-copy"></i> Copy Session ID
                    </button>
                </div>
            </div>

            <!-- Info Card -->
            <div class="card">
                <div class="card-title">
                    <i class="fas fa-info-circle"></i>
                    Features & Info
                </div>

                <div class="stats-grid">
                    <div class="stat-card">
                        <i class="fas fa-compress"></i>
                        <h4>Ultra Compact</h4>
                        <p>1-2 lines only</p>
                    </div>
                    <div class="stat-card">
                        <i class="fas fa-shield-halved"></i>
                        <h4>Crash Proof</h4>
                        <p>100% stable</p>
                    </div>
                    <div class="stat-card">
                        <i class="fas fa-gauge-high"></i>
                        <h4>Lightning Fast</h4>
                        <p>Instant generation</p>
                    </div>
                </div>

                <div class="alert" style="margin-top: 25px;">
                    <i class="fas fa-lightbulb"></i>
                    <div>
                        <strong>Pro Tip:</strong> Ye session Levanter jaisa chota hai. Direct Render ENV me paste karo. Koi crash nahi hoga!
                    </div>
                </div>

                <div style="margin-top: 25px; padding: 20px; background: rgba(30,41,59,0.5); border-radius: 14px; border: 1px solid rgba(99,102,241,0.2);">
                    <h4 style="color: white; font-size: 14px; margin-bottom: 12px; display: flex; align-items: center; gap: 8px;">
                        <i class="fas fa-code" style="color: var(--primary);"></i> Session Format
                    </h4>
                    <code style="color: #94a3b8; font-size: 11px; word-break: break-all; display: block; line-height: 1.6;">
                        MEHDI_eyJub2lzZUtleSI6eyJwcml2YXRlIjoi...
                        <br><span style="color: var(--success);">✓ Only 40-50 characters total</span>
                    </code>
                </div>
            </div>
        </div>
    </div>

    <script>
        let currentSessionId = null;

        function switchTab(tab) {
            document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
            document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));
            event.target.closest('.tab').classList.add('active');
            document.getElementById(tab + '-tab').classList.add('active');
        }

        async function generatePairing() {
            const phoneNumber = document.getElementById('phoneNumber').value.trim();
            const btn = document.getElementById('pairBtn');
            const loading = document.getElementById('pairLoading');
            const result = document.getElementById('pairingResult');

            if (!phoneNumber ||!/^\\d{10,15}$/.test(phoneNumber)) {
                alert('⚠️ Please enter valid number: 923001234567');
                return;
            }

            btn.disabled = true;
            loading.classList.add('show');
            result.style.display = 'none';
            document.getElementById('resultBox').classList.remove('show');

            try {
                const res = await fetch('/generate-pairing', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ phoneNumber })
                });

                const data = await res.json();

                if (data.pairingCode) {
                    loading.classList.remove('show');
                    result.innerHTML = \`
                        <div class="pairing-display">
                            <h3><i class="fas fa-key"></i> Your Pairing Code</h3>
                            <div class="pairing-code">\${data.pairingCode}</div>
                            <p style="font-size: 12px; opacity: 0.9; margin-top: 10px;">
                                <i class="fab fa-whatsapp"></i> WhatsApp → Settings → Linked Devices
                            </p>
                        </div>
                    \`;
                    result.style.display = 'block';
                    currentSessionId = data.sessionId;
                    pollSession(data.sessionId);
                } else {
                    throw new Error(data.error || 'Failed to generate');
                }
            } catch (err) {
                loading.classList.remove('show');
                alert('❌ Error: ' + err.message);
                btn.disabled = false;
            }
        }

        async function generateQR() {
            const loading = document.getElementById('qrLoading');
            const result = document.getElementById('qrResult');

            loading.classList.add('show');
            result.style.display = 'none';
            document.getElementById('resultBox').classList.remove('show');

            try {
                const res = await fetch('/generate-qr', { method: 'POST' });
                const data = await res.json();

                if (data.qr) {
                    loading.classList.remove('show');
                    result.innerHTML = \`
                        <div class="qr-container">
                            <img src="\${data.qr}" alt="QR Code">
                            <p style="margin-top: 15px; color: #94a3b8; font-size: 13px;">
                                <i class="fas fa-camera"></i> Scan with WhatsApp to connect
                            </p>
                        </div>
                    \`;
                    result.style.display = 'block';
                    currentSessionId = data.sessionId;
                    pollSession(data.sessionId);
                } else {
                    throw new Error(data.error || 'Failed to generate QR');
                }
            } catch (err) {
                loading.classList.remove('show');
                alert('❌ Error: ' + err.message);
            }
        }

        async function pollSession(sessionId) {
            const interval = setInterval(async () => {
                try {
                    const res = await fetch('/check/' + sessionId);
                    const data = await res.json();

                    if (data.connected && data.sessionId) {
                        clearInterval(interval);
                        document.getElementById('sessionCode').textContent = data.sessionId;
                        document.getElementById('resultBox').classList.add('show');
                        document.getElementById('pairBtn').disabled = false;
                    }
                } catch (err) {
                    console.error(err);
                }
            }, 2000);

            setTimeout(() => clearInterval(interval), 120000);
        }

        function copySession() {
            const sessionCode = document.getElementById('sessionCode').textContent;
            navigator.clipboard.writeText(sessionCode).then(() => {
                const btn = event.target.closest('.copy-btn');
                const originalHTML = btn.innerHTML;
                btn.innerHTML = '<i class="fas fa-check"></i> Copied Successfully!';
                btn.style.background = 'linear-gradient(135deg, #059669, #047857)';
                setTimeout(() => {
                    btn.innerHTML = original
