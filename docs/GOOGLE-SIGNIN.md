# Optional: Google sign-in

Phrenia works without this. Email and password accounts are enough for testing. Google's console menus change, so names below may differ a little.

1. In the Google Cloud console, create a project (or pick one).
2. Set up the OAuth consent screen (Google may call this "Google Auth Platform"). Choose External and keep it in Testing. Add your own Google account as a test user.
3. Create an OAuth client of type Web application.
   - Authorized JavaScript origin: `http://localhost:5173`
   - Authorized redirect URI: `http://localhost:5173/api/auth/callback/google`
4. Copy the client ID and secret into `apps/api/.env`:
   ```
   GOOGLE_CLIENT_ID=...
   GOOGLE_CLIENT_SECRET=...
   ```
5. Restart `pnpm dev`. The sign-in screen now shows "continue with google".

Never commit the secret. Sign-in asks only for basic profile information.
