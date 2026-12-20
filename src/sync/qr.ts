import qrcode from 'qrcode-generator';
/** Render a private invite in memory. No external QR service, tracking or URL request. */
export function drawInviteQr(canvas:HTMLCanvasElement, link:string):void {
  const qr=qrcode(0,'M');qr.addData(link);qr.make();
  const n=qr.getModuleCount(), cell=4, quiet=4;
  canvas.width=canvas.height=(n+quiet*2)*cell;
  const ctx=canvas.getContext('2d');if(!ctx)throw Error('QR rendering unavailable.');
  ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.fillStyle='#000';
  for(let row=0;row<n;row++)for(let col=0;col<n;col++)if(qr.isDark(row,col))ctx.fillRect((col+quiet)*cell,(row+quiet)*cell,cell,cell);
}
