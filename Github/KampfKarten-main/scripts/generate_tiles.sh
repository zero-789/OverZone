#!/usr/bin/env bash

# Configuration
TILE_SIZE=256
OUTPUT_DIR="../tiles"
WEBP_QUALITY=90

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color
BOLD='\033[1m'

# Helper function to create directories
create_dirs() {
    local map_name=$1
    local zoom=$2
    local x=$3
    mkdir -p "$OUTPUT_DIR/$map_name/$zoom/$x"
}

# Helper function to generate a single tile
generate_tile() {
    local input=$1
    local map_name=$2
    local zoom=$3
    local x=$4
    local y=$5
    local output="$OUTPUT_DIR/$map_name/$zoom/$x/$y.webp"

    # Skip if tile already exists
    if [ -f "$output" ]; then
        return 0
    fi

    # Calculate position and size for the tile
    local scale=$((2 ** zoom))
    local input_width=$(magick identify -format "%w" "$input")
    local input_height=$(magick identify -format "%h" "$input")

    # Calculate the size of the crop for this zoom level
    local crop_width=$((input_width / scale))
    local crop_height=$((input_height / scale))

    # Calculate the position of the crop
    local crop_x=$((x * crop_width))
    local crop_y=$((y * crop_height))

    if [ $crop_x -lt $input_width ] && [ $crop_y -lt $input_height ]; then
        # Extract the tile with magick and convert to WebP
        magick "$input" -crop ${crop_width}x${crop_height}+${crop_x}+${crop_y} -resize ${TILE_SIZE}x${TILE_SIZE} -quality $WEBP_QUALITY "$output"
    fi
}

# Export function for GNU Parallel
export -f generate_tile
export TILE_SIZE
export OUTPUT_DIR
export WEBP_QUALITY
export RED
export GREEN
export YELLOW
export BLUE
export NC
export BOLD

# Main function to process a single map
process_map() {
    local min_zoom=1
    local max_zoom=5
    local input_file=$1
    local map_name=$(basename "$input_file" .png)

    echo -e "${BOLD}${BLUE}Processing $input_file...${NC}"

    # Create base directory for this map
    mkdir -p "$OUTPUT_DIR/$map_name"

    # Process zoom levels 0 to 3
    for zoom in $(seq $min_zoom $max_zoom); do
        if [ $zoom -eq 0 ]; then
            # For zoom level 0, we only need 1 tile
            echo -e "${BOLD}Zoom $zoom:${NC} Generating 1 tile..."

            # Create directory for the single tile
            create_dirs "$map_name" "$zoom" "0"

            # Generate the single tile
            generate_tile "$input_file" "$map_name" "$zoom" "0" "0"
        else
            # For zoom levels 1-3: 2^zoom x 2^zoom tiles
            local tiles_x=$((2 ** zoom))
            local tiles_y=$((2 ** zoom))
            local total_tiles=$((tiles_x * tiles_y))

            echo -e "${BOLD}Zoom $zoom:${NC} Generating $total_tiles tiles (${tiles_x}x${tiles_y})..."

            # Create directories for the tiles
            for x in $(seq 0 $((tiles_x - 1))); do
                create_dirs "$map_name" "$zoom" "$x"
            done

            # Generate tiles in parallel
            parallel --will-cite -j 8 --progress --bar generate_tile "$input_file" "$map_name" "$zoom" ::: $(seq 0 $((tiles_x - 1))) ::: $(seq 0 $((tiles_y - 1)))
        fi

        echo -e "${GREEN}✓${NC} Zoom $zoom completed"
    done
}

# Main program
main() {
    echo -e "${BOLD}${BLUE}KampfKarten Tile Generator${NC}\n"

    # Check if ImageMagick is installed
    if ! command -v magick &> /dev/null; then
        echo -e "${RED}Error: ImageMagick is not installed.${NC}"
        echo -e "Please install it with:"
        echo -e "${YELLOW}brew install imagemagick${NC}"
        exit 1
    fi

    # Check if GNU Parallel is installed
    if ! command -v parallel &> /dev/null; then
        echo -e "${RED}Error: GNU Parallel is not installed.${NC}"
        echo -e "Please install it via:"
        echo -e "${YELLOW}brew install parallel${NC}"
        exit 1
    fi

    # Create output directory
    mkdir -p "$OUTPUT_DIR"

    # Count the number of maps
    local map_count=$(ls map*.png 2>/dev/null | wc -l)
    if [ $map_count -eq 0 ]; then
        echo -e "${RED}Error: No maps found!${NC}"
        exit 1
    fi

    echo -e "${BOLD}Found maps: $map_count${NC}\n"

    # Process all maps
    for input_file in map*.png; do
        process_map "$input_file"
        echo -e "${GREEN}✓${NC} ${BOLD}Map $(basename "$input_file") successfully processed!${NC}\n"
    done

    echo -e "${GREEN}✓${NC} ${BOLD}All maps successfully processed!${NC}"
}

# Execute the main program
main
