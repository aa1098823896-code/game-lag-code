/* cc -std=c99 -Inative examples/encode.c -lm -o example
 * The native encoder consumes events already selected by your engine. */
#include "frame_code.h"
#include <stdio.h>
#include <string.h>

int main(void) {
    FpReport report = {0};
    FpBook catalog = {0};
    char text[36];
    /* Same preset order as build 2364 in examples/catalog.json. */
    const uint16_t presets[][4] = {
        {1,0,1,6}, {2,0,1,6}, {3,0,1,6}, {4,0,1,6}, {1,1,1,6},
        {2,1,1,6}, {3,1,1,6}, {1,2,1,6}, {2,3,1,6}, {2,6,1,6}
    };
    catalog.preset_count = sizeof(presets) / sizeof(presets[0]);
    memcpy(catalog.presets, presets, sizeof(presets));

    report.release_id = 2364;
    report.os = 2;
    report.ram = 1;
    report.count = 1;
    FpPoint *event = &report.p[0];
    event->kind = FP_HITCH;
    event->scene = 1;
    event->action = 1;
    event->profile = 1;
    event->rate = 6;   /* Table index for a target of 60 fps. */
    event->part = 2;   /* Game logic. */
    event->gap = 128;  /* Milliseconds. */
    event->cost = 110;
    event->age = 2;    /* Active seconds since the interval ended. */
    event->hits = 1;

    if (fp_encode(&report, &catalog, text, sizeof text) != 17) return 1;
    puts(text);
    return strcmp(text, "F1Q8G N8JT5 9X7JX") != 0;
}
