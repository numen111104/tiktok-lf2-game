/**
 * Character Label Renderer
 * Renders text labels below characters (for TikTok usernames)
 */

define([], function() {
  
  function LabelRenderer(canvas) {
    this.canvas = canvas;
    this.labels = {}; // uid -> label data
  }

  LabelRenderer.prototype.addLabel = function(uid, text) {
    this.labels[uid] = {
      text: text,
      x: 0,
      y: 0
    };
  };

  LabelRenderer.prototype.updatePosition = function(uid, x, y) {
    if (this.labels[uid]) {
      this.labels[uid].x = x;
      this.labels[uid].y = y;
    }
  };

  LabelRenderer.prototype.removeLabel = function(uid) {
    delete this.labels[uid];
  };

  LabelRenderer.prototype.render = function() {
    const ctx = this.canvas.getContext('2d');
    if (!ctx) return;

    for (const uid in this.labels) {
      const label = this.labels[uid];
      
      // Set text style
      ctx.font = '12px Arial';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      
      // Measure text for background
      const metrics = ctx.measureText(label.text);
      const textWidth = metrics.width;
      const textHeight = 14;
      const padding = 4;
      
      // Draw background
      ctx.fillStyle = 'rgba(0, 0, 0, 0.6)';
      ctx.fillRect(
        label.x - textWidth/2 - padding,
        label.y - padding,
        textWidth + padding * 2,
        textHeight + padding * 2
      );
      
      // Draw text
      ctx.fillStyle = '#FFFFFF';
      ctx.fillText(label.text, label.x, label.y);
    }
  };

  return LabelRenderer;
});
