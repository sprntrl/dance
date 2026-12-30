// stands in for what only a phone or computer with a camera or microphone uses, so it isn't carried in the TV app
export const canListen = () => false, WAIT = 4000;
export const makeEars = () => ({ on: false, start() {}, stop() {}, undo() {} });
const gone = () => { throw new Error('This TV has no camera'); };
export const FilesetResolver = { forVisionTasks: gone }, PoseLandmarker = {}, HandLandmarker = {}, FaceLandmarker = {}, ImageSegmenter = {};
