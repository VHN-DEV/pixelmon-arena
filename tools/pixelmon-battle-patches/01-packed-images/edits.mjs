// Hàm tải ảnh của engine (NJ, engine xuất ra với tên loadImage): ảnh trong pb/ đi qua pixelmonPackedImage (prelude.js)
export default [
  {
    find: 'function NJ(a){return new Promise((e,s)=>{let t=new Image;',
    replace: 'function NJ(a){return globalThis.pixelmonPackedImage(a)||new Promise((e,s)=>{let t=new Image;',
  },
];
