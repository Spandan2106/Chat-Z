[![Architecture diagram](https://gitdiagram.com/diagram-badge.svg)](https://gitdiagram.com/spandan2106/chat-z?utm_source=readme&utm_medium=badge)
[![Architecture diagram of spandan2106/chat-z](https://gitdiagram.com/spandan2106/chat-z/diagram.png)](https://gitdiagram.com/spandan2106/chat-z?utm_source=readme&utm_medium=picture)
# Chat_Z - Real-Time Messaging Platform

Chat_Z is a revolutionary real-time messaging platform designed to connect people globally with simplicity, security, and reliability. Built with the MERN stack (MongoDB, Express, React, Node.js) and Socket.io, it offers a seamless communication experience across devices.

## 🚀 Features

### 💬 Real-Time Communication
*   **Instant Messaging:** Send and receive messages instantly with Socket.io.
*   **Group Chats:** Create and manage group conversations with multiple participants.
*   **Typing Indicators:** See when others are typing in real-time.
*   **Online Status:** View who is currently online and when they were last active.
*   **Read Receipts:** Know when your messages have been read (✓✓).

### 🔐 Security & Privacy
*   **End-to-End Encryption:** Messages are encrypted to ensure privacy.
*   **Authentication:** Secure user authentication using JWT (JSON Web Tokens).
*   **User Blocking:** Block unwanted contacts to maintain a safe environment.

### 🎨 User Experience
*   **Responsive Design:** Fully optimized for both desktop and mobile devices.
*   **Profile Management:** Update your profile picture, status, and personal details.
*   **Dark Mode:** (Coming Soon) Easy on the eyes for night-time chatting.
*   **File Sharing:** Share images, videos, and documents seamlessly.

### 🛠️ Advanced Features
*   **Video Calls:** Initiate peer-to-peer video calls with WebRTC.
*   **Status Updates:** Share temporary text or image updates with your contacts.
*   **Admin Panel:** Comprehensive dashboard for administrators to manage users and view system stats.
*   **Support Ticket System:** Integrated ticketing system for user support and inquiries.
*   **Global Search:** Find users and groups easily with a powerful search function.

## 🏗️ Tech Stack

*   **Frontend:** React.js, Vite, Context API
*   **Backend:** Node.js, Express.js
*   **Database:** MongoDB
*   **Real-Time Engine:** Socket.io
*   **Video/Audio:** Simple-Peer (WebRTC)
*   **Styling:** CSS3, Responsive Flexbox/Grid


## 📦 Installation

1.  **Clone the repository:**
    ```bash
    git clone https://github.com/yourusername/Real-time-chat--app-2026.git
    cd Real-time-chat--app-2026
    ```

2.  **Install Backend Dependencies:**
    ```bash
    cd backend
    npm install
    ```

3.  **Install Frontend Dependencies:**
    ```bash
    cd ../frontend
    npm install
    ```

4.  **Environment Variables:**
    Create a `.env` file in the `backend` directory with the following:
    ```env
    PORT=5000
    MONGO_URI=your_mongodb_connection_string
    JWT_SECRET=your_jwt_secret
    REDIS_URL=redis://127.0.0.1:6379
    NODE_ENV=development
    ```
    To enable Google sign-in and real password-reset/verification email, configure the provider variables described in [backend/AUTH_SETUP.md](backend/AUTH_SETUP.md). Do not commit provider passwords or secrets.
    For local Vite development, leave `VITE_API_URL` unset so API and Socket.IO traffic use the Vite proxy. Its backend target defaults to `http://localhost:5000`; set `VITE_BACKEND_URL` only when using a different local backend port.

5.  **Run the Application:**
    *   Start Redis in Docker: `docker compose -f compose.yaml up -d redis`
    *   **Backend (VS Code terminal 1):** `cd backend`, then `npm run dev`
    *   **Frontend (VS Code terminal 2):** `cd frontend`, then `npm run dev`
    *   The backend uses MongoDB Atlas from `backend/.env`; do not replace that URI with the example local MongoDB URI.

### Docker Compose mode

With the required MongoDB Atlas settings present in `backend/.env`, run `docker compose -f compose.yaml up --build`. The app is served on `http://localhost:5001`; Redis is also published on `127.0.0.1:6379` for local development. The backend uses the internal Compose address `redis:6379`. Port 5001 leaves port 5000 available for the VS Code backend.

## 🚀 Deployment

### Backend (Render)
1.  Connect your repo to Render.
2.  Set Root Directory to `backend`.
3.  Set Build Command to `npm install`.
4.  Set Start Command to `npm start`.
5.  Add Environment Variables from your `.env` file.

### Frontend (Vercel)
1.  Connect your repo to Vercel.
2.  Set Root Directory to `frontend`.
3.  Set Framework Preset to `Vite`.
4.  Set `VITE_API_URL` to your deployed backend API base URL, including the `/api` suffix (for example, `https://your-backend.example.com/api`).

## 📊 Performance & Concurrency Testing

Tested Socket.IO connection handling using **Grafana k6**, progressively increasing the load from 10 to 5,000 virtual users (VUs).

### Load Test Results

| Virtual Users (VUs) | p95 Connection Time | Connection Failures |
|---:|---:|---:|
| 10 | 38 ms | 0% |
| 50 | 86 ms | 0% |
| 150 | 748 ms | 0% |
| 250 | 1.89 s | 0% |
| 300 | 2.24 s | 3.00% |
| 500 | 2.27 s | 43.40% |
| 1,000 | 5.33 s | 55.30% |
| 5,000 | 13.81 s | 86.94% |

### Key Observations

- **Up to 250 VUs:** No connection failures observed.
- **At 250 VUs:** p95 connection-establishment time exceeded the 1-second target.
- **At 300 VUs:** Connection failures first appeared, affecting 3% of attempts.
- **At 5,000 VUs:** Connection failure rate reached 86.94%.

### Testing Methodology

- Simulated concurrent virtual users using Grafana k6.
- Measured Socket.IO connection-establishment time and connection failures.
- Increased load progressively to identify latency and reliability degradation.
- Maintained connections for approximately 20 seconds per test iteration.

**Note:** Results reflect the tested local environment and workload. This test evaluates connection establishment and concurrency, not message throughput or end-to-end message-delivery latency.

## 🤝 Contributing

Contributions are welcome! Please read our CONTRIBUTING.md for details on our code of conduct, and the process for submitting pull requests.

## 📄 License

This project is licensed under the MIT License - see the LICENSE file for details.

---

Created by **Spandan Das** | © 2026 Chat_Z
