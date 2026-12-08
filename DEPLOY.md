# Putting TaskManager online

The app has two halves, and each lives somewhere different:

| Half | What it is | Where it goes |
|---|---|---|
| Frontend | React app (what you see) | **Vercel** |
| Backend | Django API + database (where data is saved) | **Render** (web service + PostgreSQL) |

The Vercel site forwards every `/api/...` request to Render (set in `frontend/vercel.json`),
so to your browser it looks like one website and login cookies just work.

Nothing changes on your computer: `python manage.py runserver` and `npm run dev` work as before.

---

## Step 1: put the latest code on `main`

Render and Vercel both deploy from the `main` branch.

```powershell
cd C:\Users\HASAN\Projects\TaskManager
git add .
git commit -m "Prepare for deployment"
git push
git checkout main
git pull origin main
git merge progress
git push origin main
git checkout progress
```

## Step 2: backend on Render

1. Sign in at https://render.com with your GitHub account.
2. Click **New +** → **Blueprint**, then pick the **TaskManager** repository.
3. Render reads `render.yaml` and shows two things to create: **taskmanager-backend** (web service)
   and **taskmanager-db** (database).
4. It asks for **FRONTEND_ORIGINS**. You don't know your Vercel address yet, so leave it empty
   (you'll fill it in at Step 5).
5. Click **Apply**. The first build takes a few minutes.
6. When it says **Live**, open the service and copy its address at the top,
   for example `https://taskmanager-backend-ab12.onrender.com`.
7. Check it works: open `<that address>/api/auth/csrf/` in your browser. You should see
   something like `{"csrfToken": "..."}`.

## Step 3: tell the frontend where the backend is

Open `frontend/vercel.json` and replace `https://YOUR-BACKEND-NAME.onrender.com` with the
address from Step 2 (keep `/api/:path*` at the end). Then save it to `main`:

```powershell
git add frontend/vercel.json
git commit -m "Point Vercel at the Render backend"
git push
git checkout main
git merge progress
git push origin main
git checkout progress
```

## Step 4: frontend on Vercel

1. Sign in at https://vercel.com with GitHub.
2. **Add New…** → **Project** → **Import** the TaskManager repository.
3. Next to **Root Directory**, click **Edit** and choose **`frontend`**. This matters, because the
   React app is inside that folder.
4. Vercel detects **Vite** by itself (build command `npm run build`, output folder `dist`).
   No environment variables are needed.
5. Click **Deploy**. When it finishes, copy your site address, e.g. `https://taskmanager-xyz.vercel.app`.

## Step 5: let the backend trust your Vercel site

1. In Render, open **taskmanager-backend** → **Environment**.
2. Set **FRONTEND_ORIGINS** to your Vercel address, e.g. `https://taskmanager-xyz.vercel.app`
   (starts with `https://`, no `/` at the end).
3. Save. Render restarts the backend by itself.

## Step 6: try it

Open your Vercel address and **register a new account**. The online database starts empty;
your local accounts and tasks stay on your computer.

---

## Later changes

Keep working on `progress` as usual. Whenever you merge into `main` and push,
**Vercel and Render both update automatically** (about 1–5 minutes).
Pushes to `progress` give you a Vercel *preview* link to look at; logging in there won't work
unless you add that preview address to FRONTEND_ORIGINS too (comma-separated).

If you add a new database change (a migration), Render runs `migrate` on its own during the build.

## Good to know (free plans)

- The free Render backend **sleeps after ~15 minutes** without visitors. The first visit after that
  takes up to a minute to wake it, then it's fast again.
- Render's free PostgreSQL database **expires after a limited time** (check Render's current
  free-tier rules). Upgrade it or export your data before then if you want to keep it.

## If something goes wrong

| What you see | Likely cause | Fix |
|---|---|---|
| Login fails with "Forbidden (403)" | Vercel address missing or mistyped in FRONTEND_ORIGINS | Fix it in Render → Environment (exact `https://…`, no trailing `/`) |
| Site loads but nothing works, 404 on `/api/...` | `vercel.json` still has the placeholder address | Do Step 3 again |
| Render build fails | Read the **Logs** tab in Render | Copy the red error and ask for help |
| Very slow first load | Free backend was asleep | Wait a moment and refresh |
