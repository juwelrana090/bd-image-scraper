All three are **free** — no credit card needed. Get all 3 keys in under 10 minutes:

---

## Pexels — 200 images/request, 20,000/month free

1. Go to **https://www.pexels.com/api/**
2. Click **"Get Started"** → create account (email/Google)
3. Fill in "App Name" → `BD Image Scraper`, Purpose → `Research`
4. Your API key appears immediately on the dashboard
5. Copy it

---

## Pixabay — 200 images/request, 100 requests/minute free

1. Go to **https://pixabay.com/api/docs/**
2. Scroll up → click **"Get API Key"** / Sign up
3. Verify your email
4. Go to **https://pixabay.com/api/docs/** again — your key appears at the top after login
5. Copy it

---

## Unsplash — 50 requests/hour free

1. Go to **https://unsplash.com/developers**
2. Click **"Register as a developer"**
3. After signup → click **"New Application"**
4. Accept terms → fill App name: `BD Image Scraper`, Description: `Research`
5. Scroll down → copy **"Access Key"** (not Secret Key)

---

## Add all 3 keys to your project

Open `.env.local` in `bd-scraper-ui/` and add:

```env
PEXELS_API_KEY=your_pexels_key_here
PIXABAY_API_KEY=your_pixabay_key_here
UNSPLASH_ACCESS_KEY=your_unsplash_access_key_here
```

Then **restart the dev server**:

```bash
# Stop with Ctrl+C, then:
npm run dev
```

The sources list reloads from `/api/sources` on page load. Pexels, Pixabay, and Unsplash will switch from `no key` → `key ✓` and get auto-selected automatically.

---

## Verify it worked

Click **🔍 Test Sources** in the sidebar — you should see:

```
wikimedia:  ✓ 3 images
openverse:  ✓ 3 images
pexels:     ✓ 3 images
pixabay:    ✓ 3 images
unsplash:   ✓ 3 images
```

With all 5 sources and Face-Only Mode enabled, a single scrape with limit=100 gives you up to **500 face images** per run.
