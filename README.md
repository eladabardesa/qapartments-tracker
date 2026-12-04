# Q Apartments Devices Tracker

A full-stack application for tracking electrical devices in hotel apartments with real-time cloud sync.

## Features

- ✅ Multi-user authentication
- ✅ Real-time cloud sync across all devices
- ✅ Track devices per apartment with sections/floors
- ✅ Comments and notes for each apartment
- ✅ Edit history (who changed what, when)
- ✅ Excel export functionality
- ✅ Q Apartments branding
- ✅ Mobile-friendly (iPhone, Android)
- ✅ Works on PC browsers

## Tech Stack

**Backend:**
- Node.js + Express
- PostgreSQL database
- JWT authentication
- RESTful API

**Frontend:**
- Vanilla JavaScript (no framework needed)
- Mobile-first responsive design
- Q Apartments branded UI

## Quick Deploy to Railway

### Prerequisites
- Railway account (free: https://railway.app)
- This GitHub repository

### Deployment Steps

1. **Go to Railway Dashboard**
   - Visit https://railway.app
   - Sign in with your account

2. **Create New Project**
   - Click "New Project"
   - Choose "Deploy from GitHub repo"
   - Select this repository: `eladabardesa/qapartments-tracker`

3. **Add PostgreSQL Database**
   - In your project, click "+ New"
   - Select "Database" → "PostgreSQL"
   - Railway automatically creates and connects the database

4. **Configure Environment Variables**
   - Click on your backend service
   - Go to "Variables" tab
   - Add these variables:
     - `JWT_SECRET`: Create a random string (e.g., `your-secret-key-123abc`)
     - `DATABASE_URL`: Auto-filled by Railway from PostgreSQL
     - `NODE_ENV`: Set to `production`

5. **Deploy**
   - Railway automatically deploys on push
   - Wait ~2 minutes for build and deployment
   - Click "Generate Domain" to get your public URL

6. **Update Frontend**
   - Open `/frontend/index.html`
   - Find the line: `const API_URL = 'http://localhost:3000';`
   - Replace with your Railway backend URL
   - Commit and push changes

7. **Access Your App**
   - Frontend URL: Use Railway's static hosting or Netlify
   - Backend URL: Your Railway domain (e.g., `https://qapartments-backend-production.up.railway.app`)

## Local Development

### Backend

```bash
cd backend
npm install
cp .env.example .env
# Edit .env with your local PostgreSQL connection
npm run dev
```

### Frontend

```bash
cd frontend
# Open index.html in browser or use a local server:
python3 -m http.server 8080
# Visit http://localhost:8080
```

## Database Schema

The app automatically creates these tables on first run:

- `users` - User authentication
- `config` - Global settings (devices list, sections)
- `apartments` - Apartment data with devices, comments, history

## API Endpoints

### Authentication
- `POST /api/auth/login` - Login or create first user

### Configuration
- `GET /api/config` - Get devices and sections
- `PUT /api/config` - Update devices and sections

### Users
- `GET /api/users` - List all users
- `POST /api/users` - Add new user
- `DELETE /api/users/:username` - Remove user

### Apartments
- `GET /api/apartments` - List all apartments
- `GET /api/apartments/:number` - Get specific apartment
- `PUT /api/apartments/:number` - Create/update apartment
- `DELETE /api/apartments/:number` - Delete apartment

## First Time Setup

1. Open the app in your browser
2. Enter any username and password
3. Click Login - this creates the first user account
4. Go to Admin panel to:
   - Add more users (Thomas, etc.)
   - Customize device list
   - Add sections/floors

## Support

For issues or questions, open an issue on GitHub.

## License

MIT
