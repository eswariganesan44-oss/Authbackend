# Authentication Service Backend

This is the backend for a full-stack authentication system built with Node.js, Express (via a custom router), and Prisma ORM. It provides secure user authentication, session management, and role-based access control.

## 🚀 Technologies Used

- **Runtime:** Node.js (TypeScript)
- **Database ORM:** Prisma
- **Database:** SQLite (`dev.db` for local development)
- **Authentication:**
  - JWT (JSON Web Tokens) for session management and refresh tokens
  - Google OAuth (`google-auth-library`)
  - Email verification tokens
- **Security:** `bcrypt` for password hashing

## 📂 Project Structure

```
backend/
├── prisma/               # Database schemas and seed data
│   ├── dev.db            # SQLite Database file
│   └── schema.prisma     # Prisma data models
├── src/                  # Application source code
│   ├── config/           # Database and application configuration
│   ├── controllers/      # Route logic handlers (auth, user, admin)
│   ├── middleware/       # Authentication and validation middleware
│   ├── routes/           # API endpoint definitions
│   ├── services/         # Core business logic (authService, emailService)
│   ├── utils/            # Utilities (custom Router, JWT creation, password hashing)
│   ├── app.ts            # Application router setup
│   └── server.ts         # Server entry point
└── .env                  # Environment configuration variables
```

## ⚙️ Getting Started

### Prerequisites
- Node.js (v18 or higher recommended)
- Optional: Google Cloud Platform account for Google OAuth features.

### Installation

1. Clone the repository and navigate to the backend directory:
   ```bash
   cd Authentication/backend
   ```
2. Install dependencies:
   ```bash
   npm install
   ```
3. Set up environment variables:
   Ensure your `.env` file is configured properly. Relevant variables include:
   - `PORT`: Server port (default: 3000)
   - `JWT_SECRET`: Secret used to sign access tokens
   - `FRONTEND_URL`: URL of the frontend application (for CORS)
   - `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET`: For Google OAuth social login
4. Apply database migrations and sync Prisma:
   ```bash
   npx prisma generate
   npx prisma db push
   ```
   *(Optional)* Run the seed script to populate initial data:
   ```bash
   npm run prisma:seed # If configured in package.json
   ```

### Running the Server

- **Development Mode:**
  ```bash
  npm run dev
  ```
- **Production Compilation:**
  ```bash
  npm run build
  npm start
  ```

## 🔗 Key API Endpoints

All routes are prefixed with `/api`.

- `POST /api/auth/register` - Register a new user account (sends an email verification link)
- `POST /api/auth/login` - Authenticate a user and receive an access token & HTTP-only refresh token
- `POST /api/auth/refresh` - Refresh an expired access token using the strict HTTP-only cookie
- `POST /api/auth/logout` - Clear the user's session and delete the refresh token
- `GET /api/auth/google` - Initiate Google OAuth login
- `GET /api/users/profile` - Fetch the authenticated user's profile
- `GET /api/admin/users` - Fetch all users (requires `admin` role)

---

## 🔍 Deep Dive — Google OAuth Flow (Step by Step)

Google OAuth uses the **Authorization Code Flow**. The browser is redirected to Google, the user logs in there, and Google sends a code back to our server. We exchange that code for user info. Here is every step in detail.

### Step 1 — Frontend triggers the login

```
User clicks "Sign in with Google"
        |
        v
Login.tsx: window.location.href = 'http://localhost:3100/api/auth/google'
```

This is a **full page redirect**, not an API call. The browser navigates away from the React app entirely. This is required by the OAuth protocol because Google needs to set its own cookies and manage the redirect itself.

---

### Step 2 — Backend generates the Google redirect URL

**File:** `src/config/passport.ts`

```ts
const client = new OAuth2Client(
  process.env.GOOGLE_CLIENT_ID,      // Your app's ID from Google Cloud Console
  process.env.GOOGLE_CLIENT_SECRET,  // Your app's secret
  process.env.GOOGLE_REDIRECT_URI    // Must match what you registered in Google Console
);
```

`OAuth2Client` is from the `google-auth-library` package. It knows how to build Google OAuth URLs and verify Google tokens.

**File:** `src/controllers/googleAuthController.ts` — `googleAuthHandler`

```ts
const authorizeUrl = client.generateAuthUrl({
  access_type: 'offline',   // request a refresh_token from Google too (not used here but good practice)
  scope: [
    'https://www.googleapis.com/auth/userinfo.profile',  // get name
    'https://www.googleapis.com/auth/userinfo.email',    // get email
  ],
  prompt: 'consent'   // always show the Google consent screen
});

res.writeHead(302, { Location: authorizeUrl });
res.end();
```

`generateAuthUrl` builds a URL like:
```
https://accounts.google.com/o/oauth2/v2/auth
  ?client_id=YOUR_CLIENT_ID
  &redirect_uri=http://localhost:3100/api/auth/google/callback
  &response_type=code
  &scope=userinfo.profile+userinfo.email
  &access_type=offline
```

The `302` status code tells the browser to redirect to that URL immediately.

---

### Step 3 — Google shows its login/consent page

The browser is now on `accounts.google.com`. Google:
1. Asks the user to sign in (if not already)
2. Shows a consent screen listing what the app wants (`profile`, `email`)
3. User clicks "Allow"

---

### Step 4 — Google redirects back to our callback

After the user allows, Google redirects the browser to:
```
http://localhost:3100/api/auth/google/callback?code=4/0AX4XfWh...&scope=...
```

The `code` is a one-time authorization code. It expires in minutes and can only be used once.

---

### Step 5 — Backend exchanges the code for tokens

**File:** `src/controllers/googleAuthController.ts` — `googleCallbackHandler`

```ts
// Step A — Extract the code from the URL
const reqUrl = url.parse(req.url || '', true);
const code = reqUrl.query.code as string;  // "4/0AX4XfWh..."

// Step B — Exchange the code for Google tokens
const { tokens } = await client.getToken(code);
// tokens = { id_token: "eyJ...", access_token: "ya29...", ... }

// Step C — Verify the ID token (proves it came from Google)
const ticket = await client.verifyIdToken({
  idToken: tokens.id_token!,
  audience: process.env.GOOGLE_CLIENT_ID,  // must match your app
});

// Step D — Extract user info from the verified token
const payload = ticket.getPayload();
// payload = { email: "user@gmail.com", name: "John Doe", sub: "1234567890", ... }
```

`verifyIdToken` checks Google's cryptographic signature on the token. This guarantees the token really came from Google and wasn't tampered with. You cannot fake this without Google's private key.

---

### Step 6 — Find or create the user in our database

```ts
let user = await prisma.user.findUnique({ where: { email: payload.email } });

if (!user) {
  // First time logging in with Google — auto-register
  user = await registerUser(payload.name || 'Google User', payload.email, undefined, 'google');
  // provider = 'google', isEmailVerified = true (Google already verified it)

} else if (user.provider !== 'google') {
  // User had a local account — link it to Google and verify email
  user = await prisma.user.update({
    where: { id: user.id },
    data: { isEmailVerified: true },
  });
}
```

Three cases handled:
| Case | What happens |
|------|-------------|
| New Google user | Auto-register with `provider='google'`, `isEmailVerified=true` |
| Returning Google user | Found in DB, continue |
| Existing local account with same email | Update `isEmailVerified=true`, continue |

---

### Step 7 — Issue our own tokens and redirect to frontend

```ts
// Generate our own JWT access token (15 min)
const accessToken = generateAccessToken(user.id, user.role);

// Generate a random refresh token and save to DB
const rawRefreshToken = crypto.randomBytes(40).toString('hex');
await createRefreshToken(user.id, rawRefreshToken);

// Set the refresh token as HttpOnly cookie
const cookieStr = `refreshToken=${encodeURIComponent(rawRefreshToken)}; HttpOnly; Path=/; Max-Age=604800; SameSite=Lax`;
res.setHeader('Set-Cookie', cookieStr);

// Redirect to frontend dashboard
res.writeHead(302, { Location: `${frontendUrl}/dashboard?g_success=true` });
res.end();
```

The access token is NOT put in the URL (that would be insecure — URLs end up in browser history and server logs). Instead:
- The refresh token goes in the HttpOnly cookie
- The frontend gets the access token via the `/api/auth/refresh` call that `AuthContext` makes on page load

---

### Step 8 — Frontend picks up the session

```ts
// AuthContext.tsx — runs on page load
const urlParams = new URLSearchParams(window.location.search);
if (urlParams.has('g_success')) {
  // Clean up the ?g_success=true from the URL
  window.history.replaceState({}, document.title, window.location.pathname);
}

// Since no accessToken is in localStorage yet, fall through to refresh flow:
const res = await axios.post('/api/auth/refresh', {}, { withCredentials: true });
// Browser automatically sends the HttpOnly refreshToken cookie
setAccessToken(res.data.accessToken);  // now we have the access token in memory

const profileData = await authApi.getProfile();
setUser(profileData.user);  // user is now logged in
```

### Full Google OAuth Sequence Diagram

```
Browser           Frontend (React)        Backend              Google
   |                    |                    |                    |
   |--- click Google -->|                    |                    |
   |                    |-- redirect to ---->|                    |
   |                    |  /api/auth/google  |                    |
   |                                         |-- generateAuthUrl->|
   |<----------- 302 redirect to Google ----|--------------------|
   |                                                              |
   |------------- user logs in at Google ------------------------>|
   |<----------- 302 redirect to /api/auth/google/callback?code--|
   |                                         |                    |
   |---------------------------------------->|                    |
   |              callback hit               |-- getToken(code)-->|
   |                                         |<-- id_token -------|
   |                                         |-- verifyIdToken -->|
   |                                         |<-- payload --------|
   |                                         |                    |
   |                                         |-- DB: find/create user
   |                                         |-- generate accessToken + refreshToken
   |                                         |-- set HttpOnly cookie
   |<--- 302 redirect to /dashboard?g_success=true --------------|
   |                    |                    |
   |-- load /dashboard->|                    |
   |                    |-- POST /auth/refresh (cookie sent auto)>|
   |                    |<-- new accessToken ----------------------|
   |                    |-- GET /users/profile ------------------>|
   |                    |<-- user data ---------------------------|
   |                    |-- render Dashboard                      |
```

---

## 🔄 Deep Dive — Token Refresh Cycle (Step by Step)

The app uses a **dual-token pattern** to balance security and user experience.

### Why Two Tokens?

| Token | Type | Lifespan | Storage | Purpose |
|-------|------|----------|---------|---------|
| Access Token | JWT | 15 minutes | localStorage | Sent with every API request |
| Refresh Token | Random hex | 7 days | HttpOnly cookie | Used only to get a new access token |

**Why short-lived access tokens?**
If an access token is stolen (e.g., via XSS), the attacker can only use it for 15 minutes max. After that it's worthless.

**Why HttpOnly cookie for refresh token?**
JavaScript cannot read HttpOnly cookies at all. An XSS attack that reads `localStorage` cannot steal the refresh token.

---

### The Refresh Cycle — Explained Step by Step

#### Phase 1 — Normal Request (token still valid)

```
React page → axios interceptor adds header → backend verifies JWT → returns data
```

```
GET /api/books
Authorization: Bearer eyJhbGc...  (valid, not expired)
        |
        v
authMiddleware: jwt.verify(token, JWT_SECRET)  → success → { userId, role }
        |
        v
prisma.book.findMany()  →  sendJson(res, 200, { books })
        |
        v
Axios passes response straight through to the page
```

---

#### Phase 2 — Request Fails with 401 (token expired)

```
GET /api/books
Authorization: Bearer eyJhbGc...  (EXPIRED — 15 min passed)
        |
        v
authMiddleware: jwt.verify(token)  → throws TokenExpiredError
        |
        v
sends 401 Unauthorized
        |
        v
Axios response interceptor catches the 401:
```

```ts
// src/api/axios.ts
if (
  error.response?.status === 401 &&
  !originalRequest._retry &&            // not already retrying (prevents loop)
  originalRequest.url !== 'auth/login'  // don't intercept login failures
) {
  originalRequest._retry = true;  // mark so we don't retry again
  ...
}
```

---

#### Phase 3 — Silent Refresh

```ts
// Axios interceptor silently calls refresh
const res = await axios.post('http://localhost:3100/api/auth/refresh', {}, {
  withCredentials: true   // browser sends the HttpOnly refreshToken cookie
});
```

**On the backend** (`authController.ts` → `authService.ts`):

```ts
// Step 1 — Read the cookie
const cookies = parseCookies(req);
const refreshToken = cookies.refreshToken;  // the 80-char hex string

// Step 2 — Look up the token in the database
const tokenRecord = await prisma.refreshToken.findUnique({
  where: { token: refreshToken },
  include: { user: true },   // also load the user row
});

// Step 3 — Validate it
if (!tokenRecord) throw new Error('Token not found');
if (tokenRecord.expiresAt < new Date()) {
  await deleteRefreshToken(refreshToken);  // clean up
  throw new Error('Refresh token expired');
}

// Step 4 — Token Rotation (security)
await deleteRefreshToken(refreshToken);               // delete the old token
const newRawRefreshToken = crypto.randomBytes(40).toString('hex');
await createRefreshToken(tokenRecord.user.id, newRawRefreshToken);  // save new one

// Step 5 — Issue new access token
const accessToken = generateAccessToken(tokenRecord.user.id, tokenRecord.user.role);

return { accessToken, refreshToken: newRawRefreshToken };
```

**Token Rotation** means every refresh call consumes the old token and issues a new one. This provides an important security property: if someone steals a refresh token and uses it, the legitimate user's next request will fail (old token is gone), revealing the theft.

---

#### Phase 4 — Retry the Original Request

```ts
// Back in the axios interceptor
setAccessToken(res.data.accessToken);   // update localStorage with new token

// Retry the original failed request with the new token
originalRequest.headers['Authorization'] = `Bearer ${res.data.accessToken}`;
return api(originalRequest);   // GET /api/books — this time it succeeds
```

The page code (`BookLibrary.tsx`) never knew any of this happened. From its perspective, `bookApi.getAll()` just returned the books normally.

---

### Full Token Refresh Sequence Diagram

```
BookLibrary.tsx        Axios Interceptor        Backend              Database
      |                       |                    |                    |
      |-- bookApi.getAll() -->|                    |                    |
      |                       |-- GET /api/books ->|                    |
      |                       |  (expired token)   |-- jwt.verify() --->X (throws)
      |                       |<-- 401 Unauthorized|                    |
      |                       |                    |                    |
      |                       | (intercept 401)    |                    |
      |                       |-- POST /auth/refresh (cookie) -------->|
      |                       |                    |-- findUnique(token)|->DB
      |                       |                    |<-- tokenRecord ----|
      |                       |                    |-- delete old token |->DB
      |                       |                    |-- create new token |->DB
      |                       |                    |-- jwt.sign() new   |
      |                       |                    |-- setCookie(new)   |
      |                       |<-- 200 { accessToken: newJWT } --------|
      |                       |                    |                    |
      |                       | (update token)     |                    |
      |                       |-- GET /api/books ->|                    |
      |                       |  (new token)       |-- jwt.verify() OK  |
      |                       |                    |-- findMany books ->|->DB
      |                       |<-- 200 { books } --|                    |
      |<-- books data --------|                    |                    |
      |                       |                    |                    |
(user sees books normally, zero interruption)
```

---

### What Happens When the Refresh Token is Also Expired?

```ts
// authService.ts
if (tokenRecord.expiresAt < new Date()) {
  await deleteRefreshToken(refreshToken);  // clean up DB
  throw new Error('Refresh token expired');
}
```

```ts
// axios.ts interceptor
} catch (refreshError) {
  // Refresh also failed — user must log in again
  setAccessToken('');        // clear the old stale token
  return Promise.reject(refreshError);
}
```

`AuthContext` catches this, sets `user = null`, and React re-renders — `ProtectedRoute` detects no user and redirects to `/login`.

---

### App Startup — Silent Auth Check

When the React app first loads (or after a page refresh), `AuthContext.tsx` runs this:

```ts
useEffect(() => {
  const checkAuth = async () => {

    // 1. Do we have an access token in localStorage?
    const storedToken = getAccessToken();
    if (storedToken) {
      try {
        const profileData = await authApi.getProfile();  // try using it
        setUser(profileData.user);
        setLoading(false);
        return;  // done — user is logged in
      } catch (error) {
        // Token is expired or invalid, fall through
      }
    }

    // 2. No valid access token — try a silent refresh using the cookie
    try {
      const res = await axios.post('/api/auth/refresh', {}, { withCredentials: true });
      setAccessToken(res.data.accessToken);
      const profileData = await authApi.getProfile();
      setUser(profileData.user);
    } catch (error) {
      // Cookie also missing or expired — user must log in
      setAccessToken('');
      setUser(null);
    } finally {
      setLoading(false);  // done checking — show the page
    }
  };

  checkAuth();
}, []);
```

This means closing and reopening the browser does NOT log the user out (the HttpOnly cookie persists), which is the expected behavior for "stay logged in".

---

## 🗄️ Deep Dive — Prisma Schema Relations

### The Full Schema

```prisma
model User {
  id              String         @id @default(uuid())
  name            String
  email           String         @unique
  password        String?
  role            String         @default("user")
  isEmailVerified Boolean        @default(false)
  provider        String         @default("local")
  createdAt       DateTime       @default(now())

  refreshTokens   RefreshToken[]   // <-- relation field
  emailTokens     EmailToken[]     // <-- relation field
}

model RefreshToken {
  id        String   @id @default(uuid())
  userId    String
  token     String   @unique
  expiresAt DateTime
  user      User     @relation(fields: [userId], references: [id], onDelete: Cascade)
}

model EmailToken {
  id        String   @id @default(uuid())
  userId    String
  token     String   @unique
  expiresAt DateTime
  user      User     @relation(fields: [userId], references: [id], onDelete: Cascade)
}

model Book {
  id          String   @id @default(uuid())
  title       String
  author      String
  description String?
  isbn        String?  @unique
  genre       String?
  publishedAt String?
  createdAt   DateTime @default(now())
  updatedAt   DateTime @updatedAt
}
```

---

### Understanding Each Field Decorator

| Decorator | Meaning |
|-----------|---------|
| `@id` | This field is the primary key |
| `@default(uuid())` | Auto-generate a UUID when a row is created |
| `@default(now())` | Auto-set to current timestamp on creation |
| `@updatedAt` | Auto-update to current timestamp on every save |
| `@unique` | No two rows can have the same value for this field |
| `?` (after type) | The field is optional / nullable |
| `@default("user")` | Use `"user"` as the value if none is provided |

---

### Relations Explained

#### One-to-Many: User → RefreshToken

```
User
 id: "user-uuid-1"
 name: "Alice"
        |
        | one user can have many refresh tokens
        | (e.g. logged in on phone + laptop + tablet)
        v
RefreshToken (row 1)        RefreshToken (row 2)
 userId: "user-uuid-1"       userId: "user-uuid-1"
 token: "abc123..."          token: "xyz789..."
 expiresAt: 2024-01-15       expiresAt: 2024-01-15
```

The `userId` column in `RefreshToken` is the **foreign key** — it stores the `id` of the related User row. This is how relational databases link tables.

In Prisma, this is declared as:

```prisma
// On the RefreshToken model — the "many" side
user User @relation(fields: [userId], references: [id], onDelete: Cascade)
//                  ^                 ^                  ^
//                  userId column     User.id column     delete tokens when user deleted
```

```prisma
// On the User model — the "one" side (virtual, no DB column)
refreshTokens RefreshToken[]
```

`RefreshToken[]` on the User model is not a real database column. It's a Prisma convenience field that lets you write:
```ts
await prisma.user.findUnique({
  where: { id: userId },
  include: { refreshTokens: true }  // loads all tokens for this user
});
```

#### One-to-Many: User → EmailToken

Exactly the same structure as RefreshToken. A user can have multiple email verification tokens (e.g., if they request resend). In practice, each registration creates one token.

#### onDelete: Cascade

```prisma
user User @relation(..., onDelete: Cascade)
```

This tells the database: **when a User row is deleted, automatically delete all RefreshToken and EmailToken rows that belong to that user**.

Without this, deleting a user would fail with a foreign key constraint error (orphaned tokens would exist pointing to a non-existent user).

---

### How Relations Are Used in Code

#### When logging in — create a refresh token linked to the user

```ts
// authService.ts
await createRefreshToken(user.id, rawRefreshToken);

// tokenService.ts
await prisma.refreshToken.create({
  data: {
    userId,    // the foreign key — links to User.id
    token,
    expiresAt,
  }
});
```

#### When refreshing — load the token AND the user in one query

```ts
const tokenRecord = await prisma.refreshToken.findUnique({
  where: { token: refreshToken },
  include: { user: true },   // JOIN — also fetches the User row
});

// tokenRecord.user.id    → user's id
// tokenRecord.user.role  → user's role (needed to generate new JWT)
```

Without `include: { user: true }`, you'd need two separate queries. Prisma's `include` generates a SQL JOIN under the hood.

#### When verifying email — load the token AND the user

```ts
const emailToken = await prisma.emailToken.findUnique({
  where: { token },
  include: { user: true },
});

// then update the user
await prisma.user.update({
  where: { id: emailToken.userId },
  data: { isEmailVerified: true },
});

// then delete the used token
await prisma.emailToken.delete({ where: { id: emailToken.id } });
```

---

### Entity Relationship Diagram

```
┌─────────────────────────────────────────┐
│                   User                  │
├─────────────────────────────────────────┤
│ id              (PK, UUID)              │
│ name            String                  │
│ email           String  UNIQUE          │
│ password        String? (nullable)      │
│ role            String  DEFAULT "user"  │
│ isEmailVerified Boolean DEFAULT false   │
│ provider        String  DEFAULT "local" │
│ createdAt       DateTime                │
└───────────────────┬─────────────────────┘
                    │ 1
                    │
          ┌─────────┴─────────┐
          │                   │
          │ *                 │ *
┌─────────▼──────────┐  ┌────▼──────────────┐
│    RefreshToken    │  │    EmailToken      │
├────────────────────┤  ├────────────────────┤
│ id       (PK,UUID) │  │ id       (PK,UUID) │
│ userId   (FK→User) │  │ userId   (FK→User) │
│ token    UNIQUE    │  │ token    UNIQUE     │
│ expiresAt DateTime │  │ expiresAt DateTime  │
└────────────────────┘  └────────────────────┘

CASCADE: deleting a User deletes all their RefreshTokens and EmailTokens

┌──────────────────────────────────────────┐
│                  Book                    │
├──────────────────────────────────────────┤
│ id          (PK, UUID)                   │
│ title       String                       │
│ author      String                       │
│ description String? (nullable)           │
│ isbn        String? UNIQUE (nullable)    │
│ genre       String? (nullable)           │
│ publishedAt String? (nullable)           │
│ createdAt   DateTime  DEFAULT now()      │
│ updatedAt   DateTime  @updatedAt         │
└──────────────────────────────────────────┘

(Book has NO relation to User — it is a standalone resource
 protected only by authentication middleware, not ownership)
```

---

### Why Book Has No userId (Ownership)

Notice that `Book` has no `userId` or `createdBy` field. This is a deliberate design choice:

- Books are **shared resources** — not owned by any individual user
- Any admin can create/edit/delete any book
- Any authenticated user can read all books
- There is no concept of "my books" vs "your books"

If you wanted per-user book ownership, you would add:
```prisma
model Book {
  ...
  createdBy   String
  user        User   @relation(fields: [createdBy], references: [id])
}
```

---

### Prisma Query Patterns Used in This Project

```ts
// Find one by unique field
prisma.user.findUnique({ where: { email } })

// Find one and include related rows (JOIN)
prisma.refreshToken.findUnique({
  where: { token },
  include: { user: true }
})

// Create a new row
prisma.user.create({ data: { name, email, password, provider } })

// Update a row
prisma.user.update({
  where: { id: userId },
  data: { isEmailVerified: true }
})

// Delete a row
prisma.refreshToken.delete({ where: { token } })

// Find all, with ordering
prisma.book.findMany({ orderBy: { createdAt: 'desc' } })
```

Prisma generates fully type-safe versions of all these — if you pass a wrong field name, TypeScript catches it at compile time before it ever reaches the database.

---

## 🔒 Security Summary

| Threat | Defense Applied |
|--------|----------------|
| Password leak | bcrypt hashing with salt (SALT_ROUNDS=10) |
| XSS stealing tokens | Refresh token in HttpOnly cookie (JS cannot read it) |
| CSRF attacks | SameSite=Lax cookie attribute |
| Expired token abuse | 15-min access token lifespan |
| Refresh token theft | Token rotation — each use invalidates the old token |
| Unauthorized access | JWT verification on every protected route |
| Role escalation | Role middleware checks `user.role === 'admin'` |
| Duplicate accounts | Prisma `@unique` constraint on email |
| Unverified accounts | `isEmailVerified` check blocks login |
| Fake Google tokens | `client.verifyIdToken()` validates Google's cryptographic signature |
| Token in URL | Google callback uses cookie + redirect, never puts token in URL |
| Orphaned DB tokens | `onDelete: Cascade` removes tokens when user is deleted |
