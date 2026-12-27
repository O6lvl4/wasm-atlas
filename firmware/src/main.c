/* WAMR on Zephyr for the atlas items 76-80. What to compute, when to blink and how to
 * show a temperature is in the modules, all Almide (kernels/mcu_*.almd); this file offers
 * them the LED, the clock, the thermometer, the console and the flash. It is C because
 * Almide 0.71.3 has no bare-metal target: `almide build --target thumbv7em-none-eabihf`
 * stops with "error[E0463]: can't find crate for `std`", and Zephyr and WAMR are C APIs.
 *
 * One line in, one or more lines out,
 * over the board's serial console:
 *
 *   call M F ARGS..   load module M, call its export F, print the i64 it returns
 *   erase S / put S OFF HEX / commit S LEN CRC   write a module into flash slot S (a or b)
 *   use S             choose the slot; the choice is in flash and survives a restart
 *   mem / up / crc / reboot      pool, uptime, CRC-32 of the firmware's own flash
 *
 * M is a module built into the firmware (add blink temp fill big), a slot (a b),
 * or `slot`, the chosen one. A failed call prints `error: ...` and the loop goes on.
 * `ready` ends every answer. */
#include <stdlib.h>
#include <string.h>
#include <zephyr/kernel.h>
#include <zephyr/console/console.h>
#include <zephyr/drivers/gpio.h>
#include <zephyr/drivers/sensor.h>
#include <zephyr/storage/flash_map.h>
#include <zephyr/sys/crc.h>
#include <zephyr/sys/reboot.h>
#include "wasm_export.h"

#define POOL_SIZE DT_REG_SIZE(DT_NODELABEL(sram0))
static uint8_t pool[POOL_SIZE] __attribute__((section("AXI.pool"), aligned(8)));

static const struct gpio_dt_spec led = GPIO_DT_SPEC_GET(DT_ALIAS(led0), gpios);
static const struct device *const thermometer = DEVICE_DT_GET(DT_NODELABEL(thermometer));

/* ---- what the board offers to a module ---- */
static void led_set(wasm_exec_env_t env, int64_t on) { gpio_pin_set_dt(&led, on != 0); }
static void sleep_ms(wasm_exec_env_t env, int64_t ms) { k_msleep((int32_t)ms); }
static int64_t read_temp(wasm_exec_env_t env, int64_t sensor)
{
	struct sensor_value v;

	if (sensor_sample_fetch(thermometer) || sensor_channel_get(thermometer, SENSOR_CHAN_AMBIENT_TEMP, &v)) {
		wasm_runtime_set_exception(wasm_runtime_get_module_inst(env), "thermometer does not answer");
		return 0;
	}
	return sensor_value_to_milli(&v);
}
static NativeSymbol board[] = {
	{ "led_set", led_set, "(I)", NULL },
	{ "sleep_ms", sleep_ms, "(I)", NULL },
	{ "read_temp", read_temp, "(I)I", NULL },
};

/* Almide's out-of-memory path writes its message and exits: these two are all of WASI it uses. */
static int32_t fd_write(wasm_exec_env_t env, int32_t fd, int32_t iovs, int32_t n, int32_t written)
{
	wasm_module_inst_t in = wasm_runtime_get_module_inst(env);
	uint32_t total = 0;

	if (n < 0 || n > 16 || !wasm_runtime_validate_app_addr(in, iovs, n * 8) || !wasm_runtime_validate_app_addr(in, written, 4)) {
		return 21;
	}
	uint32_t *v = wasm_runtime_addr_app_to_native(in, iovs);

	for (int i = 0; i < n; i++) {
		if (!wasm_runtime_validate_app_addr(in, v[2 * i], v[2 * i + 1])) {
			return 21;
		}
		printk("%.*s", (int)v[2 * i + 1], (char *)wasm_runtime_addr_app_to_native(in, v[2 * i]));
		total += v[2 * i + 1];
	}
	*(uint32_t *)wasm_runtime_addr_app_to_native(in, written) = total;
	return 0;
}
static void proc_exit(wasm_exec_env_t env, int32_t code)
{
	char what[32];

	snprintk(what, sizeof(what), "the module exited with %d", code);
	wasm_runtime_set_exception(wasm_runtime_get_module_inst(env), what);
}
static NativeSymbol wasi[] = {
	{ "fd_write", fd_write, "(iiii)i", NULL },
	{ "proc_exit", proc_exit, "(i)", NULL },
};

/* ---- modules: built in, or in flash ---- */
static const uint8_t m_add[] = {
#include "mcu_add.inc"
};
static const uint8_t m_blink[] = {
#include "mcu_blink.inc"
};
static const uint8_t m_temp[] = {
#include "mcu_temp.inc"
};
static const uint8_t m_fill[] = {
#include "mcu_fill.inc"
};
static const uint8_t m_big[] = {
#include "mcu_big.inc"
};
static const struct { const char *name; const uint8_t *at; uint32_t len; } builtin[] = {
	{ "add", m_add, sizeof(m_add) },    { "blink", m_blink, sizeof(m_blink) },
	{ "temp", m_temp, sizeof(m_temp) }, { "fill", m_fill, sizeof(m_fill) },
	{ "big", m_big, sizeof(m_big) },
};

#define WORD 32 /* one flash word of the STM32H7: the smallest thing that can be written */
struct record { uint32_t magic, len, crc, slot, pad[4]; };
BUILD_ASSERT(sizeof(struct record) == WORD);
#define MAGIC 0x41544c53
#define SLOT_SIZE PARTITION_SIZE(module_a)

static const struct flash_area *area(int id)
{
	const struct flash_area *fa = NULL;

	return flash_area_open(id, &fa) ? NULL : fa;
}
static const struct flash_area *slot_area(char s)
{
	return s == 'a' ? area(PARTITION_ID(module_a)) : s == 'b' ? area(PARTITION_ID(module_b)) : NULL;
}
/* The choice is a log: the last record written is the one that counts. */
static int choice_end(char *slot)
{
	const struct flash_area *fa = area(PARTITION_ID(choice));
	struct record r;
	int off = 0;

	*slot = 0;
	for (; off + WORD <= fa->fa_size; off += WORD) {
		if (flash_area_read(fa, off, &r, WORD) || r.magic != MAGIC) {
			break;
		}
		*slot = (char)r.slot;
	}
	return off;
}
static int choose(char s)
{
	const struct flash_area *fa = area(PARTITION_ID(choice));
	struct record r = { .magic = MAGIC, .slot = s };
	char was;
	int off = choice_end(&was), e;

	if (was == 0 || off + WORD > fa->fa_size) { /* never used, or full */
		e = flash_area_erase(fa, 0, fa->fa_size);
		if (e) {
			return e;
		}
		off = 0;
	}
	return flash_area_write(fa, off, &r, WORD);
}

/* A copy in the pool: WAMR writes into the bytes it loads. */
static uint8_t *fetch(const char *name, uint32_t *len, const char **why)
{
	uint8_t *copy;
	char s = name[1] ? 0 : name[0];

	if (!strcmp(name, "slot")) {
		choice_end(&s);
	}
	for (int i = 0; i < ARRAY_SIZE(builtin); i++) {
		if (!strcmp(name, builtin[i].name)) {
			*len = builtin[i].len;
			copy = wasm_runtime_malloc(*len);
			*why = "no room for the module";
			return copy ? memcpy(copy, builtin[i].at, *len) : NULL;
		}
	}
	const struct flash_area *fa = slot_area(s);
	struct record r;

	*why = "no such module";
	if (!fa || flash_area_read(fa, SLOT_SIZE - WORD, &r, WORD) || r.magic != MAGIC || r.len > SLOT_SIZE - WORD) {
		return NULL;
	}
	*len = r.len;
	*why = "no room for the module";
	copy = wasm_runtime_malloc(r.len);
	if (copy && (flash_area_read(fa, 0, copy, r.len) || crc32_ieee(copy, r.len) != r.crc)) {
		*why = "the module in flash is damaged";
		wasm_runtime_free(copy);
		return NULL;
	}
	return copy;
}

static bool run(const char *name, const char *func, int argc, char **argv, int64_t *out)
{
	static char err[128];
	const char *why = NULL;
	uint32_t len = 0;
	wasm_module_t mod = NULL;
	wasm_module_inst_t in = NULL;
	wasm_exec_env_t env = NULL;
	wasm_function_inst_t f;
	uint8_t *bytes = fetch(name, &len, &why);

	if (!bytes) {
		goto done;
	}
	why = err;
	mod = wasm_runtime_load(bytes, len, err, sizeof(err));
	if (!mod) {
		goto done;
	}
	in = wasm_runtime_instantiate(mod, 4096, 0, err, sizeof(err));
	if (!in) {
		goto done;
	}
	env = wasm_runtime_create_exec_env(in, 4096);
	f = wasm_runtime_lookup_function(in, func);
	if (!env || !f) {
		why = env ? "no such function" : "no room for the call";
		goto done;
	}
	wasm_val_t args[4], res[1] = { { .kind = WASM_I64 } };

	if (argc != wasm_func_get_param_count(f, in) || argc > 4) {
		why = "wrong number of arguments";
		goto done;
	}
	for (int i = 0; i < argc; i++) {
		args[i] = (wasm_val_t){ .kind = WASM_I64, .of.i64 = strtoll(argv[i], NULL, 10) };
	}
	why = NULL;
	if (!wasm_runtime_call_wasm_a(env, f, wasm_func_get_result_count(f, in), res, argc, args)) {
		strncpy(err, wasm_runtime_get_exception(in), sizeof(err) - 1);
		why = err;
	}
	*out = res[0].of.i64;
done:
	if (why) {
		printk("error: %s\n", why);
	}
	if (env) {
		wasm_runtime_destroy_exec_env(env);
	}
	if (in) {
		wasm_runtime_deinstantiate(in);
	}
	if (mod) {
		wasm_runtime_unload(mod);
	}
	if (bytes) {
		wasm_runtime_free(bytes);
	}
	return !why;
}

static void answer(int e) { e ? printk("error: %d\n", e) : printk("ok\n"); }

static void command(char *line)
{
	char *w[8], *save, *t = strtok_r(line, " ", &save);
	int n = 0;
	int64_t v = 0;

	for (; t && n < 8; t = strtok_r(NULL, " ", &save)) {
		w[n++] = t;
	}
	if (!n) {
		return;
	}
	const struct flash_area *fa = n > 1 ? slot_area(w[1][0]) : NULL;

	if (!strcmp(w[0], "call") && n >= 3) {
		if (run(w[1], w[2], n - 3, w + 3, &v)) {
			printk("= %lld\n", v);
		}
	} else if (!strcmp(w[0], "erase") && fa) {
		answer(flash_area_erase(fa, 0, SLOT_SIZE));
	} else if (!strcmp(w[0], "put") && n == 4 && fa) {
		uint8_t word[WORD];

		memset(word, 0xff, WORD);
		size_t got = hex2bin(w[3], strlen(w[3]), word, WORD);

		answer(got ? flash_area_write(fa, strtoul(w[2], NULL, 10), word, WORD) : -EINVAL);
	} else if (!strcmp(w[0], "commit") && n == 4 && fa) {
		struct record r = { .magic = MAGIC, .len = strtoul(w[2], NULL, 10), .crc = strtoul(w[3], NULL, 16) };

		answer(flash_area_write(fa, SLOT_SIZE - WORD, &r, WORD));
	} else if (!strcmp(w[0], "use") && fa) {
		answer(choose(w[1][0]));
	} else if (!strcmp(w[0], "mem")) {
		mem_alloc_info_t m;

		wasm_runtime_get_mem_alloc_info(&m);
		printk("pool %u free %u peak %u\n", m.total_size, m.total_free_size, m.highmark_size);
	} else if (!strcmp(w[0], "up")) {
		printk("up %lld ms\n", k_uptime_get());
	} else if (!strcmp(w[0], "crc")) {
		printk("firmware %08x\n", crc32_ieee((const uint8_t *)DT_REG_ADDR(DT_NODELABEL(flash0)), PARTITION_SIZE(firmware_partition)));
	} else if (!strcmp(w[0], "reboot")) {
		sys_reboot(SYS_REBOOT_COLD);
	} else {
		printk("error: what?\n");
	}
}

int main(void)
{
	RuntimeInitArgs init = { .mem_alloc_type = Alloc_With_Pool,
				 .mem_alloc_option.pool = { .heap_buf = pool, .heap_size = sizeof(pool) } };
	char *nums[] = { "19", "23" }, chosen;
	int64_t sum;

	gpio_pin_configure_dt(&led, GPIO_OUTPUT_INACTIVE);
	console_getline_init();
	if (!wasm_runtime_full_init(&init) || !wasm_runtime_register_natives("board", board, ARRAY_SIZE(board)) ||
	    !wasm_runtime_register_natives("wasi_snapshot_preview1", wasi, ARRAY_SIZE(wasi))) {
		printk("error: WAMR did not start\n");
		return 0;
	}
	choice_end(&chosen);
	printk("atlas on %s, slot %c\n", CONFIG_BOARD, chosen ? chosen : '-');
	if (run("add", "add", 2, nums, &sum)) {
		printk("19 + 23 = %lld\n", sum);
	}
	for (;;) {
		printk("ready\n");
		command(console_getline());
	}
}
