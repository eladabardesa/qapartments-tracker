# Railway Deployment Guide

## Quick Start (5 minutes)

### Step 1: Create GitHub Repository

```bash
# In your terminal, navigate to this folder
cd qapartments-tracker

# Initialize git if not already done
git init
git add .
git commit -m "Initial commit: Q Apartments Tracker"

# Create repository on GitHub (replace YOUR_USERNAME)
gh repo create YOUR_USERNAME/qapartments-tracker --public --source=. --push

# Or manually:
# 1. Go to github.com/new
# 2. Name: qapartments-tracker
# 3. Make it Public
# 4. Don't initialize with README
# 5. Copy the commands to push existing repository
```

### Step 2: Deploy to Railway

1. **Go to Railway**: https://railway.app
2. **Sign in** with your GitHub account
3. **New Project** → **Deploy from GitHub repo**
4. **Select repository**: `qapartments-tracker`
5. Railway detects Node.js and starts building automatically

### Step 3: Add PostgreSQL Database

1. In your Railway project, click **"+ New"**
2. Select **"Database"** → **"PostgreSQL"**
3. Railway automatically:
   - Creates the database
   - Sets `DATABASE_URL` environment variable
   - Connects it to your backend

### Step 4: Configure Environment Variables

1. Click on your **backend service**
2. Go to **"Variables"** tab
3. Add these:
   - `JWT_SECRET`: `your-random-secret-key-here-change-this`
   - `NODE_ENV`: `production`
   - `DATABASE_URL`: **(already set by Railway)**

4. Click **"Deploy"** if it doesn't auto-deploy

### Step 5: Get Your Backend URL

1. Click on your backend service
2. Go to **"Settings"** tab
3. Click **"Generate Domain"**
4. Copy the URL (e.g., `https://qapartments-backend-production.up.railway.app`)

### Step 6: Update Frontend Configuration

1. Open `frontend/config.js`
2. Replace the placeholder URL with your Railway backend URL:

```javascript
const API_URL = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'
  ? 'http://localhost:3000'
  : 'https://YOUR-RAILWAY-URL-HERE.up.railway.app'; // Replace this!
```

3. Commit and push:
```bash
git add frontend/config.js
git commit -m "Update API URL for Railway"
git push
```

Railway will automatically redeploy.

### Step 7: Deploy Frontend

**Option A: Use Netlify (Easiest)**
1. Go to https://netlify.com
2. Drag and drop the `frontend` folder
3. Done! Get your URL

**Option B: Use Railway Static hosting**
1. Add another service in Railway
2. Select "Deploy from GitHub repo" → same repo
3. Set build command: `echo "Static files"`
4. Set start command: `npx serve frontend -l 8080`
5. Generate domain

**Option C: GitHub Pages**
1. Push `frontend` folder to `gh-pages` branch
2. Enable GitHub Pages in repo settings
3. Done!

## Testing

1. Open your frontend URL in browser
2. Enter any username/password → creates first account
3. Try logging in
4. Add apartments, devices, sections
5. Test on another device - should sync!

## Troubleshooting

### Backend not starting?
- Check Railway logs: Click service → "Deployments" → Click latest → "View Logs"
- Common issues:
  - `DATABASE_URL` not set → Add PostgreSQL database
  - Port binding error → Railway handles this automatically
  - Build failed → Check `package.json` syntax

### Frontend can't connect?
- Check browser console (F12) for errors
- Verify API_URL in `config.js` matches Railway backend URL
- Check CORS: Backend has `cors()` enabled, should work
- Try accessing backend URL directly: `https://your-url.up.railway.app/health`

### Database errors?
- Tables are created automatically on first run
- Check Railway database logs
- Verify DATABASE_URL is set correctly

## First Time Use

1. Open the app
2. Enter username: `admin`, password: `yourpassword`
3. Click Login - creates first user
4. Go to Admin panel:
   - Add sections (Floor 1, Floor 2, etc.)
   - Customize device list
   - Add more users (Thomas, etc.)
5. Start tracking apartments!

## Production Checklist

- [ ] Change `JWT_SECRET` to a random string
- [ ] Backend deployed to Railway
- [ ] PostgreSQL connected
- [ ] Frontend config updated with correct API_URL
- [ ] Frontend deployed (Netlify/Railway/GitHub Pages)
- [ ] Test login from multiple devices
- [ ] Test data sync between devices
- [ ] Excel export working

## Support

- Railway docs: https://docs.railway.app
- Issues: Open an issue on GitHub
- Backend logs: Railway dashboard → Service → Deployments → Logs

---

**Estimated deployment time: 5-10 minutes**  
**Cost: $0** (Railway free tier: 500 hours/month, Netlify free tier: unlimited)
