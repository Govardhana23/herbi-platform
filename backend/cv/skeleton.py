import numpy as np
import cv2
from skimage.morphology import skeletonize

def get_skeleton(binary_mask):
    # skimage expects boolean array False/True or 0/1
    # binary_mask from OpenCV is usually uint8 0 and 255
    bool_mask = binary_mask > 127
    
    # Perform skeletonization
    skeleton = skeletonize(bool_mask)
    
    # Convert back to uint8 image
    skeleton_img = (skeleton * 255).astype(np.uint8)
    
    # Encode skeleton image
    _, skeleton_encoded = cv2.imencode('.jpg', skeleton_img)
    
    return skeleton, skeleton_encoded.tobytes()
