"""The ROS 2 host node: loads a module and connects it to topics.
  host.py MODULE scan        /scan -> nearest (Float64), cmd_vel (Twist), decision (TwistStamped, the scan's stamp)
  host.py MODULE plan N      plan N against /clock -> cmd_vel"""
import sys
import rclpy
from geometry_msgs.msg import Twist, TwistStamped
from rclpy.node import Node
from rclpy.event_handler import SubscriptionEventCallbacks
from rclpy.parameter import Parameter
from rclpy.qos import DurabilityPolicy, QoSProfile
from sensor_msgs.msg import LaserScan
from std_msgs.msg import Bool, Float64
from kernel import Kernel


class ScanHost(Node):
    def __init__(self, module):
        super().__init__("wasm_host")
        self.kernel = Kernel(module)
        self.near = self.create_publisher(Float64, "nearest", 200)
        self.cmd = self.create_publisher(Twist, "cmd_vel", 200)
        self.decision = self.create_publisher(TwistStamped, "decision", 200)
        # `ready`, kept for late listeners: true once /scan has a source and every answer a
        # listener. A frame sent before that is lost without a trace.
        self.sources, self.told = 0, None
        self.ready = self.create_publisher(Bool, "ready", QoSProfile(depth=1, durability=DurabilityPolicy.TRANSIENT_LOCAL))
        self.create_subscription(LaserScan, "/scan", self.scan, 200, event_callbacks=SubscriptionEventCallbacks(matched=self.matched))
        self.create_timer(0.05, self.tell)

    def matched(self, info):
        self.sources = info.current_count

    def tell(self):
        now = self.sources > 0 and all(p.get_subscription_count() for p in (self.near, self.cmd, self.decision))
        if now != self.told:
            self.told = now
            self.ready.publish(Bool(data=now))

    def scan(self, msg):
        d = self.kernel.nearest(msg)
        out = TwistStamped(header=msg.header)
        out.twist.linear.x = self.kernel("decide", d)
        self.near.publish(Float64(data=d))
        self.cmd.publish(out.twist)
        self.decision.publish(out)


class PlanHost(Node):
    def __init__(self, module, plan):
        super().__init__("wasm_host", parameter_overrides=[Parameter("use_sim_time", value=True)])
        self.kernel, self.plan, self.t0 = Kernel(module), plan, None
        self.cmd = self.create_publisher(Twist, "cmd_vel", 10)
        self.create_timer(0.01, self.tick)

    def tick(self):
        now = self.get_clock().now().nanoseconds
        if self.t0 is None:
            if now == 0 or self.cmd.get_subscription_count() == 0:
                return
            self.t0 = now
        t = (now - self.t0) / 1e9
        msg = Twist()
        msg.linear.x = self.kernel("linear", self.plan, t)
        msg.angular.z = self.kernel("angular", self.plan, t)
        self.cmd.publish(msg)


rclpy.init()
module, mode = sys.argv[1], sys.argv[2]
node = ScanHost(module) if mode == "scan" else PlanHost(module, int(sys.argv[3]))
try:
    rclpy.spin(node)
except (KeyboardInterrupt, rclpy.executors.ExternalShutdownException):
    pass
