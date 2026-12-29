"""Read only public product labels on the disposable hosted emulator."""
import re
import subprocess
import sys
import time
from xml.etree import ElementTree

def adb(*args):
    return subprocess.check_output(["adb", *args], text=True)

def screen():
    adb("shell","uiautomator","dump","/sdcard/products.xml")
    nodes=ElementTree.fromstring(adb("exec-out","cat","/sdcard/products.xml"))
    return [(n.get("text",""),n.get("bounds","")) for n in nodes.iter("node") if n.get("text")]

def tap(bounds):
    x,y,r,b=map(int,re.findall(r"\d+",bounds))
    adb("shell","input","tap",str((x+r)//2),str((y+b)//2))

w,h=map(int,re.findall(r"(\d+)x(\d+)",adb("shell","wm","size"))[-1])
target=sys.argv[1]
seen=set()
refreshed=False
for i in range(22):
    labels=screen()
    retry=next((bounds for title,bounds in labels if title in ("Retry","ပြန်စမ်းရန်")),None)
    if retry and i%2==0:
        tap(retry)
        print("Retrying catalogue after network interruption")
        time.sleep(2)
        continue
    if not refreshed:
        button=next((bounds for title,bounds in labels if title in ("Refresh","ပြန်ယူရန်")),None)
        if button:
            tap(button)
            refreshed=True
            time.sleep(2)
            continue
    text=" ".join(x for x,_ in labels).translate(str.maketrans("၀၁၂၃၄၅၆၇၈၉","0123456789")).replace(",","")
    if "Rose Linen" in text: seen.add("name")
    if target in text: seen.add("price")
    if target=="32000" or "Sold out" in text or "ကုန်ပြီ" in text: seen.add("state")
    if refreshed and len(seen)==3:
        print("Verified live catalogue refresh",target)
        break
    if i in (3,10,19):
        print("Public shop check",w,h,refreshed,seen,text[:300])
    if i>1:
        start,end=(.70,.41) if i%7<5 else (.35,.78)
        adb("shell","input","swipe",str(w//2),str(int(h*start)),str(w//2),str(int(h*end)),"350")
    time.sleep(1)
else:
    raise RuntimeError("Unable to confirm published product")
