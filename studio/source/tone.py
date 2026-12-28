import numpy as np
from PIL import Image
WB=np.array([.955,1,1.075],np.float32)
def curve(a,ex=1.0):  # gentle shoulder, so windows glow and walls stay soft
    a=np.maximum(a*ex*WB,0); a=a*(a/(a+.055))**.35*1.06; k=.62; hi=k+(1-k)*(1-np.exp(-(a-k)/(1-k)*.75)); a=np.where(a>k,hi,a)
    return np.where(a<=.0031308,a*12.92,1.055*np.maximum(a,1e-9)**(1/2.4)-.055)
def tone(a,path,ex=1.0): Image.fromarray((np.clip(curve(a,ex),0,1)*255+.5).astype(np.uint8)).save(path)
