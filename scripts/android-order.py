"""Disposable signed-in order on the development emulator."""
import re
import subprocess
import time
from xml.etree import ElementTree

def adb(*args):
    return subprocess.check_output(["adb", *args], text=True)

w, h = map(int, re.findall(r"(\d+)x(\d+)", adb("shell","wm","size"))[-1])

def find(*terms, tap=True, field=False):
    for i in range(13):
        time.sleep(.8)
        adb("shell","uiautomator","dump","/sdcard/order.xml")
        tree = ElementTree.fromstring(adb("exec-out","cat","/sdcard/order.xml"))
        adb("shell","rm","-f","/sdcard/order.xml")
        for node in tree.iter("node"):
            text = node.get("text","")
            if field:
                if node.get("class") != "android.widget.EditText" or "ordinary" in text.lower():
                    continue
                if text and not any(t in text for t in terms):
                    continue
            elif not any(t in text for t in terms):
                continue
            x,y,r,b = map(int,re.findall(r"\d+",node.get("bounds")))
            if b<=y or x>=r:
                continue
            if tap:
                adb("shell","input","tap",str((x+r)//2),str((y+b)//2))
            print("Verified", terms[0])
            return
        if i:
            start,end=(.70,.40) if i%7<4 else (.38,.73)
            adb("shell","input","swipe",str(w//2),str(int(h*start)),str(w//2),str(int(h*end)),"320")
    raise RuntimeError("Missing "+terms[0])

find("Rose Linen")
find("Buy now","ယခုဝယ်ရန်")
find("Phone","ဖုန်း",field=True)
time.sleep(.8)
adb("shell","input","text","09123456789")
time.sleep(.6)
if "mInputShown=true" in adb("shell","dumpsys","input_method"):
    adb("shell","input","keyevent","BACK")
find("Review total","စုစုပေါင်းစစ်ရန်")
find("Place order","အော်ဒါတင်ရန်")
find("pending",tap=False)
subprocess.run(["node","--import","tsx","scripts/order-check.ts","--accept"],check=True)
find("Refresh order","အော်ဒါပြန်ယူရန်")
find("confirmed",tap=False)
