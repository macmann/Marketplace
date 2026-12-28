"""Disposable hosted emulator only. Never persist or print a credential screen."""
import os
import re
import subprocess
import sys
import time
from xml.etree import ElementTree


def adb(*args):
    return subprocess.check_output(["adb", *args], text=True)


def locate(labels, field=None):
    for _ in range(12):
        adb("shell", "uiautomator", "dump", "/sdcard/account.xml")
        xml = adb("exec-out", "cat", "/sdcard/account.xml")
        adb("shell", "rm", "-f", "/sdcard/account.xml")
        if not xml.strip():
            continue
        nodes = list(ElementTree.fromstring(xml).iter("node"))
        if field is not None:
            matches = [n for n in nodes if n.get("class") == "android.widget.EditText"]
            if len(matches) > field:
                return matches[field]
        else:
            for n in reversed(nodes):
                if n.get("text") in labels or n.get("content-desc") in labels:
                    return n
        time.sleep(1)
    raise RuntimeError("Account screen assertion failed: " + labels[0])


def tap(node):
    x, y, r, b = map(int, re.findall(r"\d+", node.get("bounds")))
    adb("shell", "input", "tap", str((x+r)//2), str((y+b)//2))


tap(locate(["Account", "အကောင့်"]))
if sys.argv[1] == "login":
    password = os.environ["FIXTURE_PASSWORD"]
    assert re.fullmatch("[a-f0-9]{36}", password)
    for i, value in enumerate(["ordinary@wl.invalid", password]):
        tap(locate(["credential field"], i))
        time.sleep(.6)
        adb("shell", "input", "text", value)
        if "mInputShown=true" in adb("shell", "dumpsys", "input_method"):
            adb("shell", "input", "keyevent", "BACK")
    tap(locate(["Sign in", "အကောင့်ဝင်ရန်"]))
locate(["Verified account", "အတည်ပြုပြီးသော အကောင့်"])
locate(["ordinary"])
print("Verified signed-in disposable customer", sys.argv[1])
