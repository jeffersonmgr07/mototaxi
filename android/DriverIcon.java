import java.awt.*;
import java.awt.image.BufferedImage;
import javax.imageio.ImageIO;
import java.io.File;
class DriverIcon {
 public static void main(String[] args) throws Exception {
  File file=new File(args[0]);
  BufferedImage src=ImageIO.read(file);
  BufferedImage dest=new BufferedImage(192,192,BufferedImage.TYPE_INT_ARGB);
  Graphics2D g=dest.createGraphics();
  g.setRenderingHint(RenderingHints.KEY_ANTIALIASING,RenderingHints.VALUE_ANTIALIAS_ON);
  g.drawImage(src,0,0,192,192,null);
  g.setColor(Color.WHITE);g.fillOval(110,110,82,82);
  g.setColor(new Color(0x105334));g.fillOval(114,114,74,74);
  g.setStroke(new BasicStroke(6,BasicStroke.CAP_ROUND,BasicStroke.JOIN_ROUND));
  g.setColor(Color.WHITE);g.drawOval(126,126,50,50);
  g.drawLine(127,145,151,151);g.drawLine(175,145,151,151);
  g.drawLine(151,151,151,175);g.fillOval(143,143,16,16);
  g.dispose();ImageIO.write(dest,"png",file);
 }
}
