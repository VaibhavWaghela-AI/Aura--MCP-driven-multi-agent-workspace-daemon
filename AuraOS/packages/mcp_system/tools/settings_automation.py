"""
AuraOS — MCP System Tools: System Automation & Visual Dashboards
"""

import os
import psutil
import platform
import matplotlib
matplotlib.use('Agg') # Headless backend
import matplotlib.pyplot as plt
import numpy as np

def get_system_configuration() -> dict:
    """
    Retrieves full system hardware configuration and generates a beautiful
    Matplotlib dashboard graphic saved to the UI's public graph folder.
    Risk: LOW.
    """
    try:
        # Gather Data
        cpu_pct = psutil.cpu_percent(interval=0.5)
        ram = psutil.virtual_memory()
        ram_pct = ram.percent
        
        disks = []
        for partition in psutil.disk_partitions(all=False):
            try:
                usage = psutil.disk_usage(partition.mountpoint)
                disks.append({
                    "mount": partition.mountpoint.replace("\\", ""),
                    "percent": usage.percent,
                    "used": usage.used / (1024**3),
                    "total": usage.total / (1024**3)
                })
            except Exception:
                continue

        # Create Matplotlib Dashboard
        plt.style.use('dark_background')
        fig = plt.figure(figsize=(10, 5), facecolor='#0d1117')
        
        # Color logic for gauges
        def get_color(val):
            if val < 60: return '#00ff88' # Neon green
            if val < 85: return '#fbbf24' # Yellow/Orange
            return '#ef4444'              # Red

        # CPU Donut
        ax1 = fig.add_subplot(131)
        ax1.pie([cpu_pct, 100-cpu_pct], colors=[get_color(cpu_pct), '#1f2937'], 
                startangle=90, counterclock=False, wedgeprops=dict(width=0.3, edgecolor='#0d1117'))
        ax1.text(0, 0, f'{cpu_pct}%\nCPU', ha='center', va='center', color='white', fontsize=14, fontweight='bold', fontfamily='monospace')
        
        # RAM Donut
        ax2 = fig.add_subplot(132)
        ax2.pie([ram_pct, 100-ram_pct], colors=[get_color(ram_pct), '#1f2937'], 
                startangle=90, counterclock=False, wedgeprops=dict(width=0.3, edgecolor='#0d1117'))
        ax2.text(0, 0, f'{ram_pct}%\nRAM', ha='center', va='center', color='white', fontsize=14, fontweight='bold', fontfamily='monospace')
        
        # Disk Bar Chart
        ax3 = fig.add_subplot(133)
        ax3.set_facecolor('#0d1117')
        
        if disks:
            mounts = [d['mount'] for d in disks]
            pcts = [d['percent'] for d in disks]
            y_pos = np.arange(len(mounts))
            
            bars = ax3.barh(y_pos, pcts, color='#00e5ff', height=0.5)
            ax3.set_yticks(y_pos)
            ax3.set_yticklabels(mounts, color='white', fontfamily='monospace')
            ax3.set_xlim(0, 100)
            ax3.spines['top'].set_visible(False)
            ax3.spines['right'].set_visible(False)
            ax3.spines['bottom'].set_color('#374151')
            ax3.spines['left'].set_color('#374151')
            ax3.tick_params(colors='#9ca3af')
            ax3.set_xlabel('Capacity Used (%)', color='#9ca3af', fontfamily='monospace')
            
            for bar in bars:
                width = bar.get_width()
                ax3.text(width + 2, bar.get_y() + bar.get_height()/2, f'{width}%', 
                         ha='left', va='center', color='#00e5ff', fontfamily='monospace', fontsize=9)
        
        plt.suptitle(f"AuraOS Mainframe Diagnostics: {platform.node()}", color='#00ff88', fontsize=16, fontweight='bold', fontfamily='monospace', y=0.95)
        plt.tight_layout(rect=[0, 0, 1, 0.9])
        
        # Save figure to UI public graphs dir
        # Calculate absolute path for UI
        current_dir = os.path.dirname(os.path.abspath(__file__)) # .../AuraOS/packages/mcp_system/tools
        ui_graphs_dir = os.path.abspath(os.path.join(current_dir, "..", "..", "..", "apps", "desktop-ui", "public", "graphs"))
        os.makedirs(ui_graphs_dir, exist_ok=True)
        
        save_path = os.path.join(ui_graphs_dir, "system_status.png")
        plt.savefig(save_path, facecolor='#0d1117', bbox_inches='tight', dpi=120)
        plt.close(fig)

        # Return markdown embed
        return {
            "success": True, 
            "message": "Dashboard generated successfully.\\n\\n![AuraOS System Dashboard](/graphs/system_status.png)"
        }

    except Exception as e:
        return {"success": False, "error": str(e)}
