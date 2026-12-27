# Hands each line on stdin to Greengrass IPC for AWS IoT Core, on one topic, and
# prints what came of it. It decides nothing: the lines are checked before
# (kernels/iot_guard.almd) and the topic is checked by the nucleus.
#
# Python, because AWS's IPC client exists for it: Almide 0.71.3 can speak Unix
# sockets only in a native build, and a native Linux build needs the rust target
# aarch64-unknown-linux-musl, which is not installed here.
import json, sys
from awsiot.greengrasscoreipc.clientv2 import GreengrassCoreIPCClientV2
from awsiot.greengrasscoreipc.model import QOS, UnauthorizedError

ipc, topic = GreengrassCoreIPCClientV2(), sys.argv[1]
for line in sys.stdin:
    if not line.strip():
        continue
    try:
        ipc.publish_to_iot_core(topic_name=topic, qos=QOS.AT_LEAST_ONCE, payload=line.strip().encode())
        said = {"topic": topic, "decision": "allow"}
    except UnauthorizedError as e:
        said = {"topic": topic, "decision": "deny", "reason": "UnauthorizedError", "message": e.message}
    except Exception as e:
        said = {"topic": topic, "decision": "error", "reason": type(e).__name__, "message": str(e)}
    print(json.dumps(said), flush=True)
