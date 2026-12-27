# Unpacks a system image with holes where it is zero: 8.6 GB of system.img take 2 GB of disk.
import sys, zipfile, os
z, to = sys.argv[1:]
B = 1 << 16; zero = bytes(B)
with zipfile.ZipFile(z) as f:
    for i in f.infolist():
        if i.is_dir() or '..' in i.filename: continue
        p = os.path.join(to, i.filename); os.makedirs(os.path.dirname(p), exist_ok=True)
        with f.open(i) as r, open(p, 'wb') as w:
            while (b := r.read(B)):
                if b == zero[:len(b)]: w.seek(len(b), 1)
                else: w.write(b)
            w.truncate(i.file_size)
