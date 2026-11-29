Smart Shop Browser AI

Python 3.15 intended; no Python ML packages required.
Open this smart_shop folder in VS Code.
python -m pip install -r requirements.txt
Set SERPAPI_KEY and SHOP_ADMIN_PASSWORD in PowerShell as environment variables.
python app.py
Open http://127.0.0.1:5000 in Chrome or Edge.
First scan downloads quantized OWL-ViT model and Transformers.js from public hosts. Internet and sufficient browser memory needed. Images stay in browser; selected search text goes to server and SerpAPI. Model detects configured everyday product categories, not every product. Color and shape classification removed; refine search manually. No exact SKU guarantee.

Detection retry: descriptive prompts, zoomed regions and lower confidence fallback. Possible matches must be verified.

Admin analytics: open /admin and enter SHOP_ADMIN_PASSWORD. Search and offer clicks are stored in this browser's localStorage (last 5000 events); no database, no cross-user aggregation, no verified purchases. Chart.js requires internet. Clear analytics from dashboard.
Vercel: import repository with app.py at project root, choose Flask preset, leave build defaults. Add SERPAPI_KEY, SHOP_ADMIN_PASSWORD and a stable random SHOP_SECRET_KEY as environment variables. Use HTTPS and allow camera permissions. Local Python 3.15 is independent of Vercel runtime. Do not commit credentials. Live deployment and AI inference not tested.
