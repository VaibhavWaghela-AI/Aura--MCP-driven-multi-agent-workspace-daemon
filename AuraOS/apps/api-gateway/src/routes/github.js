const express = require('express');
const axios = require('axios');
const dotenv = require('dotenv');
const path = require('path');

// Attempt to load AuraOS/.env
dotenv.config({ path: path.resolve(process.cwd(), '../../.env') });

const router = express.Router();

router.get('/repos', async (req, res) => {
  const token = process.env.GITHUB_PAT || process.env.GITHUB_TOKEN;
  
  try {
    const headers = {
      'Accept': 'application/vnd.github.v3+json',
      'User-Agent': 'AuraOS-Dashboard',
    };
    
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }

    try {
      const response = await axios.get('https://api.github.com/user/repos?sort=updated&per_page=6', { headers });
      return res.json(response.data);
    } catch (apiError) {
      // Fallback to public fetch if token fetch fails
      console.warn("Primary github API fetch failed, falling back to public:", apiError.message);
      const fallbackResponse = await axios.get('https://api.github.com/users/VaIbHaVui-code/repos?sort=updated&per_page=6', {
        headers: { 'User-Agent': 'AuraOS-Dashboard' }
      });
      return res.json(fallbackResponse.data);
    }
  } catch (error) {
    console.error('GitHub API Error:', error.message);
    res.status(500).json({ error: 'Failed to fetch GitHub data' });
  }
});

module.exports = router;
