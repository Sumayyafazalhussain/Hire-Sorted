// How wide the content of every page is: 95% of the screen on a phone,
// 90% from a tablet up, and never wider than 1440px (max-w-360) on a big screen.
export const pageWidth = "mx-auto w-[95%] md:w-[90%] 2xl:max-w-360";

// On a phone, a bar can stretch to the screen edges while its content still
// lines up with the page. The page is 95% wide, so each side gap is 2.5/95 of
// it, which is 100%/38.
export const phoneBleed = "-mx-[calc(100%/38)] px-[calc(100%/38)]";
