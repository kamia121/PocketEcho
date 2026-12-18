# Script Name: pe_data_utils.R
# Author: Kurt Hu (kuhu@mcw.edu)
# Date: 2026-12-18
# Description: Read MIMIC labels and PocketEcho results, join them, and pick the camera subset.
#
# Assumes load_libraries.R has been sourced by the calling script

#' Read the MIMIC A4C FileList with reference volumes and EF.
#'
#' @param path Path to FileList.csv.
#' @return Tibble keyed by clip (the DICOM file name without extension).
read_reference <- function(path) {
  readr::read_csv(path, show_col_types = FALSE, col_types = readr::cols(.default = "c")) |>
    dplyr::mutate(
      clip = as.character(study_id),
      dplyr::across(c(LVEDV_A4C, LVESV_A4C, LVEF_A4C, LVEDV_BP, LVESV_BP, LVEF_BP,
                      frame_rate, duration_seconds, number_of_frames), as.numeric)
    ) |>
    dplyr::select(clip, patient_id, manufacturer, manufacturer_model, frame_rate,
                  duration_seconds, number_of_frames, LVEDV_A4C, LVESV_A4C,
                  ref_ef = LVEF_A4C, ref_ef_bp = LVEF_BP)
}

#' Read one run-app.mjs JSONL file into a flat tibble.
#'
#' Rows with a harness error are kept and marked so failures stay in the denominator.
#'
#' @param path Path to the JSONL output.
#' @param arm Label for the acquisition arm, "native" or "camera".
#' @return Tibble with one row per clip.
read_app_results <- function(path, arm) {
  lines <- readr::read_lines(path)
  rows <- purrr::map(lines[nzchar(lines)], jsonlite::fromJSON, simplifyVector = FALSE)
  pick <- function(x, key) if (is.null(x[[key]])) NA else x[[key]]
  tibble::tibble(
    clip = purrr::map_chr(rows, ~ as.character(.x$clip)),
    arm = arm,
    app_ef = purrr::map_dbl(rows, ~ as.numeric(pick(.x, "ef"))),
    screened_ef = purrr::map_dbl(rows, ~ as.numeric(pick(.x, "screened"))),
    grade = purrr::map_chr(rows, ~ as.character(pick(.x, "pageGrade"))),
    pairs = purrr::map_dbl(rows, ~ as.numeric(pick(.x, "pairs"))),
    passed = purrr::map_dbl(rows, ~ as.numeric(pick(.x, "passed"))),
    harness_error = purrr::map_chr(rows, ~ as.character(pick(.x, "harnessError"))),
    crop_mode = purrr::map_chr(rows, ~ as.character(pick(.x, "cropMode"))),
    build = purrr::map_chr(rows, ~ as.character(pick(.x, "build")))
  ) |>
    # A rerun after a harness error appends a new row. Keep the last row per clip.
    dplyr::group_by(clip) |>
    dplyr::slice_tail(n = 1) |>
    dplyr::ungroup()
}

#' Join app results to the reference and derive error terms.
#'
#' @param reference Tibble from read_reference().
#' @param results Tibble from read_app_results().
#' @param valid_ef Length-2 range; app EF outside it is set to NA and counted as no EF.
#' @return Tibble with difference (app minus reference) and absolute error.
join_results <- function(reference, results, valid_ef = c(0, 100)) {
  unknown <- setdiff(stats::na.omit(unique(results$grade)), c("green", "yellow", "red"))
  if (length(unknown)) stop("Unexpected app grade: ", paste(unknown, collapse = ", "))
  results |>
    dplyr::inner_join(reference, by = "clip") |>
    dplyr::mutate(
      implausible_ef = is.finite(app_ef) & (app_ef < valid_ef[1] | app_ef > valid_ef[2]),
      app_ef = dplyr::if_else(implausible_ef, NA_real_, app_ef),
      has_ef = is.finite(app_ef),
      diff = app_ef - ref_ef,
      abs_err = abs(diff),
      # The app's grades are green, yellow and red (worker.js). Anything else would silently drop out.
      grade = factor(dplyr::coalesce(grade, "none"), levels = c("green", "yellow", "red", "none"))
    )
}

#' Pick one clip per patient with a fixed seed, for the primary independent-sample analysis.
#'
#' @param data Joined tibble.
#' @param seed Integer seed.
#' @return Tibble with one row per patient.
one_clip_per_patient <- function(data, seed) {
  set.seed(seed)
  data |>
    dplyr::mutate(.u = stats::runif(dplyr::n())) |>
    dplyr::group_by(patient_id) |>
    dplyr::slice_min(.u, n = 1, with_ties = FALSE) |>
    dplyr::ungroup() |>
    dplyr::select(-.u)
}

#' Select the camera-arm subset: one clip per patient, stratified by reference EF.
#'
#' Strata are EF below 40, 40 to below 50, and 50 or more, sampled as evenly as the
#' data allow so reduced EF is represented. Selection uses labels only, never app output.
#'
#' @param reference Tibble from read_reference(), restricted to clips that converted.
#' @param n Target number of clips.
#' @param seed Integer seed.
#' @return Tibble of selected clips in random playback order.
select_camera_subset <- function(reference, n, seed) {
  per_patient <- one_clip_per_patient(reference, seed)
  strata <- per_patient |>
    dplyr::mutate(stratum = cut(ref_ef, c(-Inf, 40, 50, Inf), right = FALSE,
                                labels = c("<40", "40-49", ">=50")))
  quota <- rep(floor(n / 3), 3)
  quota[3] <- n - sum(quota[1:2])
  avail <- table(strata$stratum)
  short <- pmax(quota - as.integer(avail), 0)
  quota <- pmin(quota, as.integer(avail))
  quota[3] <- quota[3] + sum(short)
  set.seed(seed + 1L)
  picked <- purrr::map2_dfr(levels(strata$stratum), quota, function(s, k) {
    pool <- dplyr::filter(strata, stratum == s)
    pool[sample.int(nrow(pool), min(k, nrow(pool))), ]
  })
  picked[sample.int(nrow(picked)), ]
}

#' Clip IDs that dicom-video.mjs converted without error.
#'
#' @param path Path to manifest.jsonl.
#' @return Character vector of clip IDs.
read_manifest_ids <- function(path) {
  rows <- purrr::map(readr::read_lines(path), jsonlite::fromJSON, simplifyVector = FALSE)
  purrr::map_chr(purrr::keep(rows, ~ is.null(.x$error)), ~ as.character(.x$clip))
}
