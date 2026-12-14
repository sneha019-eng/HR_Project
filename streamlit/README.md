# SkillOrbit L&D — Streamlit Deployment Guide

Made by Sneha Lad & Harsh Rajput

## Files Included for Streamlit Community Cloud
- `app.py` — Complete 5-tab SkillOrbit L&D Python application
- `requirements.txt` — Python package dependencies (`streamlit`, `pandas`, `google-genai`)
- `.streamlit/config.toml` — Navy & Teal executive UI theme

## Deploy to Streamlit Community Cloud
1. Push the contents of this `streamlit/` folder (`app.py`, `requirements.txt`, and `.streamlit/config.toml`) to a GitHub repository root.
2. Go to [share.streamlit.io](https://share.streamlit.io) and click **New app**.
3. Select your repository, branch, and set **Main file path** to `app.py`.
4. Under **Advanced settings -> Secrets**, add:
   ```toml
   GEMINI_API_KEY = "YOUR_GEMINI_API_KEY"
   ```
5. Click **Deploy**.
