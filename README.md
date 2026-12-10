# ✋ SignBridge AI — Real-Time Sign Language & Vision Intelligence Platform

[![React](https://img.shields.io/badge/Frontend-React%20%7C%20Vite%20%7C%20TypeScript-61DAFB?logo=react)](https://react.dev/)
[![Flask](https://img.shields.io/badge/Backend-Flask%20%7C%20Python%203.10+-000000?logo=flask)](https://flask.palletsprojects.com/)
[![MediaPipe](https://img.shields.io/badge/Vision-Google%20MediaPipe%20Hands-4285F4?logo=google)](https://mediapipe.dev/)
[![HuggingFace](https://img.shields.io/badge/Model-Hugging%20Face%20ResNet18-FFD21E?logo=huggingface)](https://huggingface.co/)
[![Gemini](https://img.shields.io/badge/AI-Google%20Gemini%20Vision-8E75FF?logo=google-gemini)](https://deepmind.google/technologies/gemini/)

> **SignBridge AI** is an assistive platform designed to eliminate communication barriers for Deaf and Hard-of-Hearing individuals. It translates hand gestures into spoken voice in real time, reconstructs streams into fluid sentences, describes surrounding environments, and dispatches emergency SOS alerts — using only a standard webcam.

---

## 🌟 Key Features

### 1. ✋ Dual-Mode Sign Translator (`/translator`)
- **Word Signs Mode:** Detects multi-letter signs (e.g. `HELLO`, `PLEASE`, `WATER`, `EAT`) using a normalized landmark vector model with top-3 confidence metrics.
- **Single Letters (Fingerspelling) Mode:** Translates ASL letters **A–Z** with a dedicated engine selector:
  - **Hugging Face ResNet18**: Deep learning CNN trained on ASL letter imagery.
  - **Custom Landmark Model**: Distance-normalized landmark classifier.
- **Strict Anti-Hallucination Guard:** Minimum **0.45** confidence gating and a 6-frame (~1.5s) stability buffer to eliminate false predictions when hands leave the frame.

### 2. 🎯 Interactive Sign Trainer (`/trainer`)
- Collect custom 63-dimensional landmark samples directly from your webcam.
- Train custom word signs or single letter shapes in seconds with visual target tracking.
- Pre-trained dataset (`samples.json`) and trained model (`model.pkl`) included out-of-the-box.

### 3. 💬 Two-Way Conversation (`/conversation`)
- **Hearing to Deaf:** Real-time Speech-to-Text continuous transcription.
- **Deaf to Hearing:** Type or sign replies with automatic **Text-to-Speech (TTS)** voice readout.

### 4. 👁️ Surroundings Vision Intelligence (`/vision`)
- Captures webcam snapshot and leverages **Google Gemini Vision AI** to describe room surroundings, doors, obstacle locations, and path safety via continuous audio narration.

### 5. 🚨 One-Tap Emergency SOS (`/emergency`)
- Transmits live GPS coordinates, pre-configured medical cards, and high-contrast visual alert banners for instant assistance.

---

## 🧠 AI Models & Architecture

```
                       Webcam Input Frame
                               │
            ┌──────────────────┴──────────────────┐
            ▼                                     ▼
   MediaPipe Hands (21 3D Points)          Cropped Hand Image Box
            │                                     │
   Wrist Normalization (63 floats)         PyTorch Image Preprocessor
            │                                     │
   RandomForest Classifier (Scikit-Learn) Hugging Face ResNet18 (PyTorch)
            │                                     │
            └──────────────────┬──────────────────┘
                               ▼
                   Confidence Gate (≥ 0.45)
                               │
                   6-Frame Stability Buffer
                               │
            ┌──────────────────┼──────────────────┐
            ▼                  ▼                  ▼
    Live Stream Display   TTS Voice Readout   Gemini AI Sentence Builder
```

| AI Engine | Model Architecture | Primary Task |
|---|---|---|
| **Google MediaPipe** | 21-point 3D Landmark Detector | Extracts hand joint spatial coordinates $(x,y,z)$ at 60 FPS. |
| **Custom Gesture Model** | Scikit-Learn RandomForest Pipeline | Classifies 63-dimensional wrist-normalized vectors for word signs. |
| **Hugging Face Model** | PyTorch ResNet18 (`huzaifanasirrr/realtime-sign-language-translator`) | Classifies cropped hand imagery for ASL letters A–Z. |
| **Google Gemini Vision** | Gemini 1.5 / 2.0 Flash Multimodal LLM | Zero-shot visual scene understanding & sentence reconstruction. |
| **Speech Engine** | Browser Web Speech Synthesis (`src/utils/tts.ts`) | Voice-guarded cross-browser Text-to-Speech readout. |

---

## 🚀 Quick Start Guide

### Prerequisites
- **Node.js** v18.0 or higher
- **Python** 3.10 or higher
- Webcam & microphone access

---

### 1. Backend Setup

```bash
cd backend

# Create virtual environment
python -m venv venv
source venv/bin/activate  # On Windows: venv\Scripts\activate

# Install dependencies
pip install -r requirements.txt

# Configure environment variables
cp .env.example .env
# Add your GEMINI_API_KEY in backend/.env

# Run Flask backend server
python app.py
```
*Backend runs on `http://localhost:5000`*

---

### 2. Frontend Setup

```bash
cd frontend1/signbridge-ai

# Install dependencies
npm install

# Run Vite dev server
npm run dev
```
*Frontend runs on `http://localhost:3000`*

---

## 🔌 Backend API Reference

| Method | Endpoint | Description |
|---|---|---|
| `POST` | `/classify` | Classifies 63-float landmark vector using RandomForest model. |
| `POST` | `/fingerspell` | Classifies base64/multipart webcam image using HuggingFace ResNet18. |
| `POST` | `/collect` | Saves a landmark vector sample for a target sign label. |
| `POST` | `/train` | Retrains the RandomForest classifier on accumulated samples. |
| `GET`  | `/gesture-status` | Returns training status, available classes, and sample counts. |
| `POST` | `/sentence` | Reconstructs gesture token stream into a coherent sentence using Gemini AI. |
| `POST` | `/describe` | Analyzes image frame with Gemini Vision AI to describe room surroundings. |

---

## 🛡️ Privacy & Performance

- **Zero Video Retention:** Hand tracking and classification operate on coordinate vectors and transient image frames in memory. No raw video streams are recorded or saved.
- **Robust Distance Scaling:** Landmark coordinates are normalized relative to wrist position and middle-finger scale, ensuring identical recognition accuracy whether close to or far from the camera.

---

## 📄 License

Distributed under the **MIT License**. See `LICENSE` for details.
