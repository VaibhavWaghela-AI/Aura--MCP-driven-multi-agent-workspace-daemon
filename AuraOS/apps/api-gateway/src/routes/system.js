const express = require("express");
const os = require("os");

const router = express.Router();

router.get("/stats", (req, res) => {
  try {
    const totalMemory = os.totalmem();
    const freeMemory = os.freemem();
    const usedMemory = totalMemory - freeMemory;
    const memoryUsagePercent = ((usedMemory / totalMemory) * 100).toFixed(2);
    
    const dist = {
      episodic: Math.round(parseFloat(memoryUsagePercent) * 0.60),
      knowledge: Math.round(parseFloat(memoryUsagePercent) * 0.25),
      preferences: Math.round(parseFloat(memoryUsagePercent) * 0.15)
    };

    res.json({
      status: "ok",
      memory: {
        total: totalMemory,
        free: freeMemory,
        used: usedMemory,
        usagePercent: parseFloat(memoryUsagePercent)
      },
      distribution: dist,
      cpu: {
        cores: os.cpus().length,
        model: os.cpus()[0]?.model || "Unknown CPU"
      },
      uptime: os.uptime(),
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    res.status(500).json({ error: "Failed to fetch system stats" });
  }
});

const si = require("systeminformation");

router.get("/full-stats", async (req, res) => {
  try {
    const cpu = await si.currentLoad();
    const mem = await si.mem();
    const battery = await si.battery();
    const graphics = await si.graphics();
    const fs = await si.fsSize();
    const network = await si.networkStats();

    const mainDisk = fs.length > 0 ? fs[0] : null;
    const mainNet = network.length > 0 ? network[0] : null;

    res.json({
      cpu_percent: cpu.currentLoad,
      ram_percent: (mem.active / mem.total) * 100,
      ram_used: (mem.active / (1024 ** 3)).toFixed(1) + " GB",
      ram_total: (mem.total / (1024 ** 3)).toFixed(1) + " GB",
      gpu_percent: graphics.controllers.length > 0 ? (graphics.controllers[0].memoryUsed / graphics.controllers[0].memoryTotal) * 100 || 0 : 0,
      gpu_name: graphics.controllers.length > 0 ? graphics.controllers[0].model : "Unknown GPU",
      disk_percent: mainDisk ? mainDisk.use : 0,
      disk_used: mainDisk ? (mainDisk.used / (1024 ** 3)).toFixed(1) + " GB" : "0 GB",
      disk_total: mainDisk ? (mainDisk.size / (1024 ** 3)).toFixed(1) + " GB" : "0 GB",
      battery_percent: battery.percent || 100,
      battery_status: battery.isCharging ? "Charging" : "Discharging",
      network_up: mainNet ? (mainNet.tx_sec / (1024 ** 2)).toFixed(1) + " Mbps" : "0 Mbps",
      network_down: mainNet ? (mainNet.rx_sec / (1024 ** 2)).toFixed(1) + " Mbps" : "0 Mbps"
    });
  } catch (error) {
    res.status(500).json({ error: "Failed to fetch full stats" });
  }
});

module.exports = router;
