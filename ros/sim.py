"""The virtual robot: owns /clock (10 ms steps at the speed of real time), follows the last
/cmd_vel, publishes /odom. The motion itself is kernels/robot_sim.almd."""
import math
import rclpy
from geometry_msgs.msg import Twist
from nav_msgs.msg import Odometry
from rclpy.node import Node
from rosgraph_msgs.msg import Clock
from kernel import Kernel

STEP = 10_000_000


class Sim(Node):
    def __init__(self):
        super().__init__("virtual_robot")
        self.kernel, self.ns, self.v, self.w = Kernel("/wasm/robot_sim.wasm"), 0, 0.0, 0.0
        self.clock = self.create_publisher(Clock, "/clock", 10)
        self.odom = self.create_publisher(Odometry, "/odom", 200)
        self.create_subscription(Twist, "/cmd_vel", self.command, 10)
        self.create_timer(STEP / 1e9, self.tick)

    def command(self, m):
        self.v, self.w = m.linear.x, m.angular.z

    def tick(self):
        self.kernel("step", self.v, self.w, STEP / 1e9)
        self.ns += STEP
        c = Clock()
        c.clock.sec, c.clock.nanosec = divmod(self.ns, 1_000_000_000)
        self.clock.publish(c)
        o = Odometry()
        o.header.stamp, o.header.frame_id = c.clock, "odom"
        o.pose.pose.position.x, o.pose.pose.position.y = self.kernel("x"), self.kernel("y")
        h = self.kernel("heading")
        o.pose.pose.orientation.z, o.pose.pose.orientation.w = math.sin(h / 2), math.cos(h / 2)
        o.twist.twist.linear.x, o.twist.twist.angular.z = self.v, self.w
        self.odom.publish(o)


rclpy.init()
try:
    rclpy.spin(Sim())
except (KeyboardInterrupt, rclpy.executors.ExternalShutdownException):
    pass
