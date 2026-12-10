// All artwork is original inline geometry. Keep imported strings out of these fragments.
const paths = {
  atlas:'<path d="m3 5 6-2 6 3 6-2v15l-6 2-6-3-6 2zM9 3v15m6-12v15"/>',
  compass:'<circle cx="12" cy="12" r="9"/><path d="m16 7-3 6-6 4 4-7z"/>',
  library:'<path d="M3 5h4v14H3zM9 4h4v15H9zM15 6l3-1 4 13-3 1z"/>',
  book:'<path d="M12 6c-2-2-6-3-10-2v14c4-1 7 0 10 2 3-2 6-3 10-2V4c-4-1-8 0-10 2zm0 0v14"/>',
  sources:'<path d="M4 7h16M5 7l7-4 7 4M5 19h14M4 21h16M7 9v8m5-8v8m5-8v8"/>',
  search:'<circle cx="10" cy="10" r="6.5"/><path d="m15 15 5 5"/>',
  filter:'<path d="M3 7h5m4 0h9M3 17h10m4 0h4"/><circle cx="10" cy="7" r="2"/><circle cx="15" cy="17" r="2"/>',
  map:'<circle cx="5" cy="12" r="2.5"/><circle cx="17" cy="5" r="2.5"/><circle cx="18" cy="18" r="2.5"/><path d="m7 11 8-5M7 13l9 4"/>',
  list:'<path d="M8 6h13M8 12h13M8 18h13M3 6h.1M3 12h.1M3 18h.1"/>',
  back:'<path d="m14 5-7 7 7 7"/>',forward:'<path d="m10 5 7 7-7 7"/>',
  plus:'<path d="M12 5v14M5 12h14"/>',minus:'<path d="M5 12h14"/>',
  fit:'<path d="M9 4H4v5m11-5h5v5M4 15v5h5m11-5v5h-5"/>',
  close:'<path d="m6 6 12 12M18 6 6 18"/>',down:'<path d="m6 9 6 6 6-6"/>',
  arrow:'<path d="M4 12h15m-6-6 6 6-6 6"/>',upRight:'<path d="M5 19 19 5M8 5h11v11"/>',
  pen:'<path d="m4 20 1-5L16 4l4 4L9 19zM13 7l4 4"/>',
  contrast:'<circle cx="12" cy="12" r="9"/><path d="M12 3v18a9 9 0 0 0 0-18" fill="currentColor"/>',
  download:'<path d="M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4"/>',
  upload:'<path d="M12 16V4m-5 5 5-5 5 5M4 16v4h16v-4"/>',
  save:'<path d="M4 3h13l3 3v15H4zM8 3v6h8V3M8 21v-8h8v8"/>',
  compare:'<path d="M3 6h16m-4-4 4 4-4 4M21 18H5m4-4-4 4 4 4"/>'
}
export type Icon = keyof typeof paths;
export const icon=(name:Icon)=>'<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round">'+paths[name]+'</svg>';
export const seal='<svg aria-hidden="true" viewBox="0 0 44 44" fill="none"><path fill="#9e4534" d="M1 1h42v42H1z"/><path d="M4 4h36v36H4z" stroke="#dbb971" stroke-width=".7"/><path d="m22 6 3 9 9-4-5 9 9 2-9 3 4 8-9-4-2 9-3-9-9 5 5-9-9-3 9-3-4-8 9 4z" stroke="#e9cd89" stroke-width=".8"/><path d="m22 7 2 13 12 2-13 2-1 13-2-13-12-2 12-2z" fill="#ead198"/><path d="m22 17 5 5-5 5-5-5z" fill="#843829" stroke="#e9cd89" stroke-width=".9"/></svg>';
export const rose='<svg viewBox="0 0 100 100" fill="none" aria-hidden="true"><g stroke="currentColor" stroke-width=".85"><circle cx="50" cy="50" r="29"/><circle cx="50" cy="50" r="25"/><path d="M50 7v86M7 50h86m-71-28 56 56m-56 0 56-56"/><path d="m50 10 6 33 21-20-20 21 33 6-33 6 20 21-21-20-6 33-6-33-21 20 20-21-33-6 33-6-20-21 21 20z" fill="var(--canvas)"/><path d="M50 10v40l6-7zm40 40H50l7 6zM50 90V50l-6 7zM10 50h40l-7-6z" fill="currentColor"/><circle cx="50" cy="50" r="3" fill="var(--canvas)"/></g></svg>';
