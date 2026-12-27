# Items 81-85: ROS 2 Jazzy, rosbag2, and wasmtime to run the kernels in the host node.
FROM ros:jazzy-ros-core
RUN apt-get update \
 && apt-get install -y --no-install-recommends ros-jazzy-rosbag2-py ros-jazzy-ros2bag ros-jazzy-rosbag2-storage-mcap python3-pip \
 && pip3 install --no-cache-dir --break-system-packages wasmtime \
 && apt-get purge -y python3-pip && apt-get autoremove -y && rm -rf /var/lib/apt/lists/*
