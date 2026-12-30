import cv2
import numpy as np

def segment_plant(image_bytes):
    # Decode image
    np_arr = np.frombuffer(image_bytes, np.uint8)
    img = cv2.imdecode(np_arr, cv2.IMREAD_COLOR)
    
    # Resize for faster processing
    desired_width = 800
    if img.shape[1] > desired_width:
        scale = desired_width / img.shape[1]
        img = cv2.resize(img, (desired_width, int(img.shape[0] * scale)))
        
    # Convert to HSV
    hsv = cv2.cvtColor(img, cv2.COLOR_BGR2HSV)
    
    # Define green color range to isolate plant (these values might need tuning depending on camera/plant)
    lower_green = np.array([25, 40, 40])
    upper_green = np.array([90, 255, 255])
    
    # Create mask
    mask = cv2.inRange(hsv, lower_green, upper_green)
    
    # Morphological operations to remove noise
    kernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (5, 5))
    mask = cv2.morphologyEx(mask, cv2.MORPH_OPEN, kernel, iterations=1)
    mask = cv2.morphologyEx(mask, cv2.MORPH_CLOSE, kernel, iterations=2)
    
    # Apply mask to original image
    result = cv2.bitwise_and(img, img, mask=mask)
    
    # Calculate confidence (ratio of plant pixels to total pixels)
    plant_pixels = cv2.countNonZero(mask)
    total_pixels = mask.shape[0] * mask.shape[1]
    confidence = plant_pixels / total_pixels if total_pixels > 0 else 0.0
    
    # Encode results back to JPEG
    _, result_encoded = cv2.imencode('.jpg', result)
    _, mask_encoded = cv2.imencode('.jpg', mask)
    
    return result_encoded.tobytes(), mask, img.shape, float(confidence)
