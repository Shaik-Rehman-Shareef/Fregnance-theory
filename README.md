# Fragrance Theory — storefront + shop server

The shop is plain HTML, CSS and JavaScript, with no build step. A small Node server in `server/` serves it and adds what a browser can't do alone:

- orders
- coupon checks and usage limits
- newsletter sign-ups and contact messages
- the private store admin, behind a password

## Structure

```
index.html              page shell: header, footer, bag drawer, menu, search
assets/css/styles.css   all styles (colour tokens at the top)
assets/js/settings.js   placeholder; the server writes this file on the fly (published settings)
assets/js/data.js       catalogue: collections, products, prices, site config (+ applies the settings)
assets/js/pricing.js    order maths (discounts, shipping), shared by the shop and the server
assets/js/ui.js         icons, logo, bottles, packaging art
assets/js/store.js      bag + wishlist (localStorage); coupon checks and orders go to the server
assets/js/views.js      pages: home, shop, product, bag, checkout, order, etc.
assets/js/app.js        router, drawers, search, animations, coupon box
assets/js/intro.js      opening silk curtain (WebGL)
assets/js/silk.js       moving silk backgrounds (WebGL)
server/server.js        the shop server (Node 22.13+, no packages)
server/lib/             database, catalogue sandbox, helpers
server/admin/           the store admin (served only at the secret address)
Dockerfile, docker-compose.yml, deploy/Caddyfile   running it 24/7 with HTTPS
```

## Run it on your computer

You need [Node.js](https://nodejs.org) 22.13 or newer; the current LTS is fine. There are no packages to install.

```
cd server
npm start
```

The first start prints three things in the terminal:

- the shop address, `http://localhost:3000/`
- the admin's private address
- a random admin password, shown once only. Write it down.

To choose the password yourself, copy `server/.env.example` to `server/.env` and fill in `ADMIN_PASSWORD` (and `ADMIN_PATH`) **before** the first start.

If you open `index.html` straight from the folder, the shop still shows. Without the server, though, the bag can't check coupons or place orders.

## Run it 24/7 (with HTTPS)

### On a VPS with Docker (DigitalOcean, Hetzner, Lightsail…)

1. Point the domain's DNS `A` record at the server. Do the same for `www`, or delete the `www` block in `deploy/Caddyfile`.
2. Copy the project to the server and create `.env` next to `docker-compose.yml`:
   ```
   DOMAIN=fragrancetheory.in
   ADMIN_PASSWORD=a-long-password-only-you-know
   ADMIN_PATH=studio-something-private
   ```
3. Run `docker compose up -d --build`.

Caddy gets and renews the HTTPS certificate. Both containers restart on their own after a crash or a reboot. The data lives in the `shop-data` volume.

### On a platform (Render, Railway, Fly.io)

1. Deploy with the `Dockerfile`.
2. Attach a **persistent disk or volume mounted at `/data`**. Without one, orders are lost on every deploy.
3. Set the environment variables below, including `TRUST_PROXY=1`.

### Without Docker

1. Run `node --disable-warning=ExperimentalWarning server/server.js` under a process manager (systemd or pm2), so it restarts on its own.
2. Put it behind Caddy or nginx for HTTPS.
3. Set `TRUST_PROXY=1`.

### Environment variables

| Variable | What it does |
| --- | --- |
| `PORT` | Port to listen on (default 3000). |
| `ADMIN_PASSWORD` | Admin password for the **first** start only. After that it can only be changed in the admin, on the Password tab. At least 10 characters. |
| `ADMIN_PATH` | The admin's private address, e.g. `studio-7k2q9x` → `https://your-domain/studio-7k2q9x/`. If blank, one is made up at first start and printed at every start. |
| `DATA_DIR` | Folder for the database and its daily backups (default `server/data`; `/data` in Docker). |
| `TRUST_PROXY` | Set to `1` behind a proxy that handles HTTPS, so the server sees visitors' real addresses and marks cookies secure. |
| `PUBLIC_ORIGIN` | Optional: the shop's public address, e.g. `https://fragrancetheory.in`. |

### Backups

- **Automatic:** once a day the server copies the database into `DATA_DIR/backups/`, keeping the last 14 days.
- **On demand:** in the admin, **Preview & publish → Download full database**.

Keep a copy off the server now and then.

## Store admin

- **Where it lives:** only at `ADMIN_PATH`. Nothing on the shop links to it, it is hidden from search engines, and `/admin` doesn't exist.
- **Signing in:** use the admin password. After 8 wrong tries from one address, sign-in pauses for 15 minutes.
- **Sessions:** they end after 12 hours idle, and after 7 days at most.

What each tab does:

- **Overview:**
  - orders and revenue for today, the last 7 days and the last 30 days
  - orders awaiting payment
  - best sellers
  - sales and coupons running
- **Orders:**
  - every order, with customer, address, items and totals
  - filter, search and export to CSV
  - set the order status: new → confirmed → packed → shipped → delivered, or cancelled
  - set the payment status, and keep private notes
- **Products, Categories, Price chart, Sales, Store settings:** work as before.
- **Coupons:** work as before. A code can now be limited to a total number of uses and to a number of uses per customer (matched by email or phone).
- **Customers:** contact-form messages, which you can mark as answered, and newsletter sign-ups, which you can export to CSV.
- **Preview & publish:**
  - Edits save to the server as a draft as you go.
  - **Preview** shows you the draft on the shop. Only you see it, and only while signed in.
  - **Publish** puts the draft live for everyone at once.
  - Earlier versions can be loaded back.
- **Password:** change the admin password. This signs out every other device. There's no "forgot password" link yet.

## How orders work (for now)

The server prices every order again, from its own copy of the catalogue (`data.js` + `pricing.js` with the published settings). A price changed in the browser therefore can't change what's charged.

The server also checks the coupon and its limits, saves the order, and shows the customer an order page they can reopen.

- **Cash on delivery** orders are ready to send.
- **UPI and card** orders are saved as **Awaiting payment**, because the payment gateway is the next step. Until then, confirm the payment yourself and mark the order **Paid** in the admin.

## Routes

- `#/` · `#/shop` · `#/shop/<collection>` · `#/product/<slug>`
- `#/cart` · `#/checkout` · `#/order/<id>` · `#/wishlist`
- `#/about` · `#/contact` · `#/account` · `#/info/{shipping|returns|faq|privacy|terms}`

`index.html?open=cart` opens the bag on load.

## Placeholders to replace

| What | Where |
| --- | --- |
| Prices: attars 3/6/8/12 ml, EDP 30/50/100 ml | admin → Price chart (defaults in `FT.sizes`, `data.js`) |
| Set prices (Discovery Set, Attar Set — **Attar Set price still to confirm**) | admin → Products → Gift sets |
| Liquid colour of each scent | admin → Products (defaults in `RAW`, `data.js`) |
| Email, phone, Instagram handle, sample threshold, gift-wrap price | admin → Store settings |
| Bottle photos (one cut-out per size) and where the liquid sits in each | `assets/img/bottles/` + `PHOTO` in `ui.js` |
| Logo | `assets/img/logo.png` (favicon: `favicon.png`) |
| Opening curtain | `.intro` markup in `index.html`, styles under "Opening curtain" in `styles.css` |
| Policy copy (shipping, returns, FAQ…) | `INFO` / `FAQ` in `views.js` |
| Scents featured in the hero | `featured` in `V.home` (`views.js`) |
| Home bestseller rail order | `bestOrder` in `V.home` (`views.js`) |

`assets/img/src/` holds the original photos the cut-outs were made from; the site doesn't load them.

Still to connect:

- **payment gateway** (next step)
- **customer accounts** (`V.account` in `views.js`)
- **order emails** to customers

## Image credits

Ingredient photos on the home page (`assets/img/stage/`) are cut-outs from Wikimedia Commons:

| Image | Source | Author | Licence |
| --- | --- | --- | --- |
| star anise, cinnamon, clove | Gewuerze 004 2024 08 10.jpg | Friedrich Haag | CC BY-SA 4.0 |
| agarwood | Kayu Gaharu (2).jpg | Muhamad Fahrizal Leo Pratama | CC BY-SA 4.0 |
| jasmine | Jasminum sambac pic.jpg | Elavarasi.v | CC BY-SA 4.0 |
| saffron | Iran saffron threads.jpg | Rainer Zenz | Public domain |
| rose petals | Red Rose Petals (4386388455).jpg | THOR | CC BY 2.0 |

- CC BY and BY-SA images need credit wherever they're shown. Keep this table, and before launch add a line to the site footer or an image-credits page.
- The cut-outs are adaptations, so the BY-SA files stay under BY-SA.

The travertine stand (`assets/img/stage/plinth.png`) is rendered from code for this site and uses no outside image.
#   F r e g n a n c e - t h e o r y  
 