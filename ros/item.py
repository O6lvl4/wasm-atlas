"""item.py N: starts the nodes of item N as processes of their own, plays the input,
listens to the topics and prints what it heard as one line of JSON. It judges nothing;
checks/0NN.mjs does."""
import json
import math
import random
import signal
import subprocess
import sys
import time
import rclpy
from geometry_msgs.msg import Twist, TwistStamped
from nav_msgs.msg import Odometry
from rclpy.node import Node
from rclpy.qos import DurabilityPolicy, QoSProfile
from rosbag2_interfaces.srv import Resume
from sensor_msgs.msg import LaserScan
from std_msgs.msg import Bool, Float64

NAN, INF = math.nan, math.inf
procs = []


def start(*cmd):
    p = subprocess.Popen(cmd, stdout=sys.stderr, stderr=sys.stderr)
    procs.append(p)
    return p


def stop(p, sig=signal.SIGINT):
    p.send_signal(sig)
    p.wait(20)
    procs.remove(p)


def host(module, *args, ns=None):
    return start("python3", "/ros/host.py", f"/wasm/{module}.wasm", *args, *(["--ros-args", "-r", f"__ns:=/{ns}"] if ns else []))


def spin(node, done, timeout=60):
    end = time.monotonic() + timeout
    while not done():
        if time.monotonic() > end:
            raise TimeoutError(done.__name__ if hasattr(done, "__name__") else "waiting")
        rclpy.spin_once(node, timeout_sec=0.02)


def pause(node, seconds):
    end = time.monotonic() + seconds
    spin(node, lambda: time.monotonic() > end)


def ready(node, prefix=""):
    """A test for `spin`: this host has heard a source and has listeners for its answers."""
    last = [False]
    node.create_subscription(Bool, f"{prefix}/ready", lambda m: last.__setitem__(0, m.data), QoSProfile(depth=1, durability=DurabilityPolicy.TRANSIENT_LOCAL))
    return lambda: last[0]


def ns(stamp):
    return stamp.sec * 1_000_000_000 + stamp.nanosec


def scan(at_ns, ranges, start_deg=-90.0, step_deg=1.0):
    m = LaserScan(angle_min=math.radians(start_deg), angle_increment=math.radians(step_deg), range_min=0.05, range_max=10.0)
    m.angle_max = math.radians(start_deg + step_deg * (len(ranges) - 1))
    m.header.frame_id = "laser"
    m.header.stamp.sec, m.header.stamp.nanosec = divmod(at_ns, 1_000_000_000)
    m.ranges = [float(r) for r in ranges]
    return m


def beams(back=3.0, start_deg=-90, n=181, **at):
    """`n` beams of 1 degree at `back` metres, but for those named: d5=0.8, m90=0.2 (minus 90)."""
    r = [back] * n
    for k, v in at.items():
        r[(int(k[1:]) * (-1 if k[0] == "m" else 1) - start_deg) % 360] = v
    return r


def item81(node):
    out = {}
    for name, plan, until in (("straight", 0, 3.0), ("square", 1, 9.0)):
        got = []
        sub = node.create_subscription(Odometry, "/odom", got.append, 200)
        sim = start("python3", "/ros/sim.py")
        spin(node, lambda: got)
        h = host("robot", "plan", str(plan))
        moving = lambda: next((ns(o.header.stamp) for o in got if o.twist.twist.linear.x), None)
        spin(node, lambda: moving() and ns(got[-1].header.stamp) - moving() > until * 1e9)
        stop(h), stop(sim)
        node.destroy_subscription(sub)
        out[name] = [[ns(o.header.stamp), o.pose.pose.position.x, o.pose.pose.position.y, o.twist.twist.linear.x, o.twist.twist.angular.z] for o in got]
    return out


def item82(node):
    cases = {
        "condition": scan(0, beams(d90=0.2, m90=0.2, d5=0.8, d0=NAN)),
        "full_circle": scan(0, beams(start_deg=0, n=360, d90=0.2, m90=0.2, m5=0.8, d0=NAN, d180=0.1), start_deg=0.0),
        "edge_15_in_16_out": scan(0, beams(d15=0.9, d16=0.3, m16=0.3)),
        "other_invalid": scan(0, beams(d0=0.0, d1=-INF, d2=0.04, d3=10.5, d4=INF, m3=1.5)),
        "nothing_there": scan(0, beams(back=INF, d90=0.2)),
        "front_blind": scan(0, [NAN if abs(a) <= 15 else 0.4 for a in range(-90, 91)]),
    }
    got, out = [], {}
    node.create_subscription(Float64, "/nearest", got.append, 10)
    pub = node.create_publisher(LaserScan, "/scan", 10)
    node.create_subscription(Twist, "/cmd_vel", lambda m: None, 10)
    node.create_subscription(TwistStamped, "/decision", lambda m: None, 10)
    up = ready(node)
    host("brake_old", "scan")
    spin(node, lambda: up() and pub.get_subscription_count())
    pause(node, 0.5)
    for name, m in cases.items():
        got.clear()
        pub.publish(m)
        spin(node, lambda: got, 10)
        out[name] = repr(got[0].data)
    return out


def item83(node):
    decisions, cmds, odom = [], [], []
    node.create_subscription(TwistStamped, "/decision", decisions.append, 200)
    node.create_subscription(Twist, "/cmd_vel", cmds.append, 200)
    node.create_subscription(Odometry, "/odom", odom.append, 200)
    pub = node.create_publisher(LaserScan, "/scan", 200)
    start("python3", "/ros/sim.py")
    node.create_subscription(Float64, "/nearest", lambda m: None, 200)
    up = ready(node)
    host("brake_old", "scan")
    spin(node, lambda: up() and pub.get_subscription_count() and odom and node.count_subscribers("/cmd_vel") == 2)
    pause(node, 0.5)
    distances, before = [0.6] * 5 + [0.4] * 5 + [0.6] * 3, []
    for i, d in enumerate(distances):
        pub.publish(scan((i + 1) * 100_000_000, beams(d0=d, d90=0.2)))
        spin(node, lambda: len(decisions) > i and len(cmds) > i, 10)
        pause(node, 0.1)
        before.append([odom[-1].twist.twist.linear.x, odom[-1].pose.pose.position.x])
    return {"distances": distances, "cmd_vel": [c.linear.x for c in cmds], "robot": before,
            "decisions": [[ns(d.header.stamp), d.twist.linear.x] for d in decisions]}


def record(node, frames, rate=20):
    """The frames as a live /scan topic, written by `ros2 bag record`."""
    pub = node.create_publisher(LaserScan, "/scan", 200)
    rec = start("ros2", "bag", "record", "-o", "/out/bag", "--topics", "/scan")
    spin(node, lambda: pub.get_subscription_count())
    pause(node, 1)
    for m in frames:
        pub.publish(m)
        pause(node, 1 / rate)
    pause(node, 1)
    stop(rec)
    node.destroy_publisher(pub)


def bag_info():
    import rosbag2_py
    i = rosbag2_py.Info().read_metadata("/out/bag", "")
    return {"messages": i.message_count, "storage": i.storage_identifier, "topics": [[t.topic_metadata.name, t.topic_metadata.type, t.message_count] for t in i.topics_with_message_count]}


def replay(node, controllers, count):
    """`ros2 bag play` into fresh host processes; what each of them commanded."""
    got = {n: ([], [], []) for n in controllers}
    subs, hosts, waits = [], [], [ready(node, f"/{n}") for n in controllers]
    for n, module in controllers.items():
        d, c, near = got[n]
        subs += [node.create_subscription(TwistStamped, f"/{n}/decision", d.append, 200), node.create_subscription(Twist, f"/{n}/cmd_vel", c.append, 200),
                 node.create_subscription(Float64, f"/{n}/nearest", near.append, 200)]
        hosts.append(host(module, "scan", ns=n))
    play = start("ros2", "bag", "play", "/out/bag", "--start-paused")
    spin(node, lambda: all(r() for r in waits))
    pause(node, 0.5)
    resume = node.create_client(Resume, "/rosbag2_player/resume")
    spin(node, resume.service_is_ready)
    answer = resume.call_async(Resume.Request())
    spin(node, answer.done)
    spin(node, lambda: play.poll() is not None)
    pause(node, 1)
    procs.remove(play)
    for h in hosts:
        stop(h)
    for s in subs:
        node.destroy_subscription(s)
    return {n: [[ns(x.header.stamp), y.linear.x, x.twist.linear.x, repr(z.data)] for x, y, z in zip(d, c, near)] if len(d) == len(c) == len(near) else None
            for n, (d, c, near) in got.items()}


def item84(node):
    # A robot that nears a wall and backs away, seen by a noisy lidar that loses beams.
    rnd = random.Random(84)
    frames = []
    for i in range(100):
        d = 0.9 + 0.7 * math.cos(i / 99 * 2 * math.pi)
        r = [NAN if rnd.random() < 0.05 else d / max(math.cos(math.radians(a)), 0.2) + rnd.gauss(0, 0.01) for a in range(-90, 91)]
        frames.append(scan(1000_000_000_000 + i * 50_000_000, r))
    record(node, frames)
    return {"bag": bag_info(), "runs": [replay(node, {"run": "brake_old"}, 100)["run"] for _ in range(2)]}


def item85(node):
    # 1.21 m to 0.71 m, five frames at 0.70 m, on to 0.39 m.
    distances = [1.21 - 0.02 * i for i in range(26)] + [0.70] * 5 + [0.69 - 0.02 * i for i in range(16)]
    record(node, [scan(2000_000_000_000 + i * 50_000_000, beams(d0=d, d90=0.2)) for i, d in enumerate(distances)])
    return {"bag": bag_info(), "distances": distances, **replay(node, {"old": "brake_old", "new": "brake_new"}, len(distances))}


rclpy.init()
node = Node("atlas_check")
try:
    print(json.dumps(globals()["item" + sys.argv[1]](node)))
finally:
    for p in procs:
        p.kill()
