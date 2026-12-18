# Script Name: load_libraries.R
# Author: Kurt Hu (kuhu@mcw.edu)
# Date: 2026-12-18
# Description: Package bootstrap for the PocketEcho MIMIC A4C validation.
#
# Sourced first by run_all.R and by each step script.

#' Load every package the validation scripts call.
#'
#' @return Invisibly TRUE once packages are attached or installed.
load_project_libraries <- function() {
  if (file.exists(here::here("renv", "activate.R"))) source(here::here("renv", "activate.R"))
  if (!requireNamespace("pacman", quietly = TRUE)) install.packages("pacman", repos = "https://cloud.r-project.org")
  pacman::p_load(
    here, dplyr, tidyr, readr, stringr, purrr, tibble, jsonlite,
    ggplot2, patchwork, flextable, officer, pROC, lme4
  )
  invisible(TRUE)
}
